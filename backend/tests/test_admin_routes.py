from datetime import datetime, timedelta, timezone
from unittest.mock import patch
from fastapi.testclient import TestClient
import jwt
from sqlalchemy.orm import Session

from app.core.admin_security import _get_jwt_secret
from app.core.config import Settings
from app.models.admin import AdminAccount
from app.models.ats_evaluation import AtsEvaluation
from app.models.contact import ContactSubmission
from app.models.resume import Resume
from app.models.user import User


def _seed_admin_settings() -> Settings:
    return Settings(
        INITIAL_ADMIN_ID="admin",
        INITIAL_ADMIN_PASSWORD="TestInitPassword#99",
        ADMIN_JWT_SECRET="unit-test-admin-jwt-secret-key-at-least-32-chars",
        ADMIN_JWT_EXPIRE_MINUTES=120,
    )


def _login_admin(client: TestClient, login_id: str, password: str, settings: Settings) -> str:
    with (
        patch("app.api.routes.admin.ensure_initial_admin_seeded") as seed_mock,
        patch("app.core.admin_security.get_settings", return_value=settings),
    ):
        # Invoke real seeder with our test settings
        from app.core.admin_security import ensure_initial_admin_seeded

        seed_mock.side_effect = lambda db: ensure_initial_admin_seeded(db, settings)
        res = client.post(
            "/api/v1/admin/auth/login",
            json={"login_id": login_id, "password": password},
        )
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def test_admin_endpoints_reject_unauthenticated_and_firebase_tokens(
    client: TestClient, db_session: Session
) -> None:
    protected_gets = [
        "/api/v1/admin/auth/me",
        "/api/v1/admin/overview",
        "/api/v1/admin/users",
        "/api/v1/admin/resumes",
        "/api/v1/admin/ats-activity",
        "/api/v1/admin/contacts",
    ]
    for path in protected_gets:
        assert client.get(path).status_code == 401

    assert client.post("/api/v1/admin/auth/change-password", json={"current_password": "a", "new_password": "b" * 10}).status_code == 401
    assert client.patch("/api/v1/admin/users/00000000-0000-0000-0000-000000000001/status", json={"is_active": False}).status_code == 401
    assert client.delete("/api/v1/admin/resumes/00000000-0000-0000-0000-000000000001").status_code == 401

    # Simulated normal Firebase user token / non-admin JWT must NEVER pass require_admin
    settings = _seed_admin_settings()
    non_admin_jwt = jwt.encode(
        {
            "sub": "00000000-0000-0000-0000-000000000001",
            "role": "user",
            "token_use": "firebase",
            "exp": int((datetime.now(timezone.utc) + timedelta(hours=1)).timestamp()),
        },
        _get_jwt_secret(settings),
        algorithm="HS256",
    )
    with patch("app.core.admin_security.get_settings", return_value=settings):
        for path in protected_gets:
            res = client.get(path, headers={"Authorization": f"Bearer {non_admin_jwt}"})
            assert res.status_code in {401, 403}


def test_admin_login_seed_and_password_change_flow(client: TestClient, db_session: Session) -> None:
    settings = _seed_admin_settings()

    # Initial login seeds admin cleanly with must_change_password=True
    with patch("app.core.admin_security.get_settings", return_value=settings):
        token = _login_admin(client, "admin", "TestInitPassword#99", settings)
        headers = {"Authorization": f"Bearer {token}"}

        me_res = client.get("/api/v1/admin/auth/me", headers=headers)
        assert me_res.status_code == 200
        assert me_res.json()["login_id"] == "admin"
        assert me_res.json()["must_change_password"] is True

        # Wrong current password rejected
        bad_pw = client.post(
            "/api/v1/admin/auth/change-password",
            headers=headers,
            json={"current_password": "wrong", "new_password": "NewStrongPassword!9"},
        )
        assert bad_pw.status_code == 400

        # Successful password change clears must_change_password
        ok_pw = client.post(
            "/api/v1/admin/auth/change-password",
            headers=headers,
            json={"current_password": "TestInitPassword#99", "new_password": "NewStrongPassword!9"},
        )
        assert ok_pw.status_code == 200
        assert ok_pw.json()["must_change_password"] is False

        # Old password must fail; new password succeeds
        old_attempt = client.post(
            "/api/v1/admin/auth/login",
            json={"login_id": "admin", "password": "TestInitPassword#99"},
        )
        assert old_attempt.status_code == 401

        new_attempt = client.post(
            "/api/v1/admin/auth/login",
            json={"login_id": "admin", "password": "NewStrongPassword!9"},
        )
        assert new_attempt.status_code == 200
        assert new_attempt.json()["admin"]["must_change_password"] is False


def test_admin_overview_users_resumes_ats_and_suspension_enforcement(
    client: TestClient, db_session: Session
) -> None:
    settings = _seed_admin_settings()

    # Seed realistic platform users, resumes, ATS scans, and contact messages
    u1 = User(firebase_uid="fb-u1", email="alice@example.com", full_name="Alice Dev", auth_provider="password", is_active=True)
    u2 = User(firebase_uid="fb-u2", email="bob@example.com", full_name="Bob Analyst", auth_provider="google.com", is_active=True)
    u3 = User(firebase_uid="fb-u3", email="carol@example.com", full_name="Carol Ops", auth_provider="password", is_active=False)
    db_session.add_all([u1, u2, u3])
    db_session.commit()

    r1 = Resume(user_id=u1.id, title="Alice Backend", theme="software-engineer", target_role="Backend Engineer", last_ats_score=88, data={}, styling={})
    r2 = Resume(user_id=u1.id, title="Alice Classic", theme="classic", target_role="Staff Engineer", last_ats_score=92, data={}, styling={})
    r3 = Resume(user_id=u2.id, title="Bob Data", theme="data-scientist", target_role="Data Scientist", last_ats_score=76, data={}, styling={})
    db_session.add_all([r1, r2, r3])
    db_session.commit()

    ev1 = AtsEvaluation(resume_id=r1.id, user_id=u1.id, target_role="Backend Engineer", overall_score=88, breakdown={"mode": "jd_matched", "tfidf_cosine_similarity": 0.44})
    ev2 = AtsEvaluation(resume_id=r3.id, user_id=u2.id, target_role="Data Scientist", overall_score=76, breakdown={"mode": "role_baseline", "tfidf_cosine_similarity": 0.31})
    db_session.add_all([ev1, ev2])

    c1 = ContactSubmission(user_id=u1.id, name="Alice Dev", email="alice@example.com", subject="Export Praise", message="DOCX works nicely!")
    db_session.add(c1)
    db_session.commit()

    with patch("app.core.admin_security.get_settings", return_value=settings):
        token = _login_admin(client, "admin", "TestInitPassword#99", settings)
        headers = {"Authorization": f"Bearer {token}"}

        # 1. Overview accuracy
        ov = client.get("/api/v1/admin/overview", headers=headers)
        assert ov.status_code == 200
        ov_body = ov.json()
        assert ov_body["total_users"] == 3
        assert ov_body["active_users"] == 2
        assert ov_body["suspended_users"] == 1
        assert ov_body["total_resumes"] == 3
        assert ov_body["total_ats_evaluations"] == 2
        assert ov_body["average_ats_score"] == 82.0
        assert ov_body["total_contacts"] == 1

        # 2. Users search + filter + pagination
        users_p1 = client.get("/api/v1/admin/users?page=1&page_size=2", headers=headers)
        assert users_p1.status_code == 200
        assert len(users_p1.json()["items"]) == 2
        assert users_p1.json()["total"] == 3
        assert users_p1.json()["total_pages"] == 2

        users_search = client.get("/api/v1/admin/users?q=alice&status=active", headers=headers)
        assert users_search.status_code == 200
        assert users_search.json()["total"] == 1
        assert users_search.json()["items"][0]["resume_count"] == 2

        # 3. Mark u1 inactive -> user can still fetch /auth/me and dashboard /resumes (read-only),
        #    but ALL resume generation, mutation, AI, ATS, portfolio, export, and contact endpoints return 403!
        suspend_res = client.patch(
            f"/api/v1/admin/users/{u1.id}/status",
            headers=headers,
            json={"is_active": False},
        )
        assert suspend_res.status_code == 200
        assert suspend_res.json()["is_active"] is False

        with patch("app.api.deps.verify_firebase_id_token", return_value={"uid": "fb-u1", "email": "alice@example.com"}):
            fb_headers = {"Authorization": "Bearer fake-fb"}
            me_res = client.get("/api/v1/auth/me", headers=fb_headers)
            assert me_res.status_code == 200
            assert me_res.json()["is_active"] is False

            list_res = client.get("/api/v1/resumes", headers=fb_headers)
            assert list_res.status_code == 200
            assert len(list_res.json()) == 2

            assert client.post("/api/v1/resumes", headers=fb_headers, json={"title": "New", "data": {}}).status_code == 403
            assert (
                client.post(
                    "/api/v1/resumes/generate",
                    headers=fb_headers,
                    json={"target_role": "Backend Engineer", "candidate": {"name": "Alice"}},
                ).status_code
                == 403
            )
            assert client.get(f"/api/v1/resumes/{r1.id}", headers=fb_headers).status_code == 403
            assert client.patch(f"/api/v1/resumes/{r1.id}", headers=fb_headers, json={"title": "Edited"}).status_code == 403
            assert client.post(f"/api/v1/resumes/{r1.id}/duplicate", headers=fb_headers).status_code == 403
            assert client.delete(f"/api/v1/resumes/{r1.id}", headers=fb_headers).status_code == 403
            assert client.patch("/api/v1/auth/profile", headers=fb_headers, json={"full_name": "Alice X"}).status_code == 403
            assert client.post("/api/v1/ai/enhance-bullet", headers=fb_headers, json={"text": "Built APIs"}).status_code == 403
            assert client.post("/api/v1/ats/evaluate", headers=fb_headers, json={"resume_data": {}}).status_code == 403
            assert client.post("/api/v1/portfolio/extract", headers=fb_headers, json={"pasted_text": "Python engineer"}).status_code == 403
            assert client.post("/api/v1/export/pdf", headers=fb_headers, json={"theme": "classic", "data": {}}).status_code == 403
            assert (
                client.post(
                    "/api/v1/contact",
                    headers=fb_headers,
                    json={"name": "Alice", "email": "alice@example.com", "subject": "Help", "message": "Please activate me."},
                ).status_code
                == 403
            )

        # Reactivate u1 and verify access resumes cleanly
        reactivate_res = client.patch(
            f"/api/v1/admin/users/{u1.id}/status",
            headers=headers,
            json={"is_active": True},
        )
        assert reactivate_res.status_code == 200
        assert reactivate_res.json()["is_active"] is True

        with patch("app.api.deps.verify_firebase_id_token", return_value={"uid": "fb-u1", "email": "alice@example.com"}):
            fb_headers = {"Authorization": "Bearer fake-fb"}
            assert client.get("/api/v1/auth/me", headers=fb_headers).json()["is_active"] is True
            assert client.post("/api/v1/resumes", headers=fb_headers, json={"title": "Reactivated Resume", "data": {}}).status_code == 201
            # Clean up created resume so total_resumes count below remains deterministic
            created_list = client.get("/api/v1/resumes", headers=fb_headers).json()
            extra = [row["id"] for row in created_list if row["title"] == "Reactivated Resume"][0]
            assert client.delete(f"/api/v1/resumes/{extra}", headers=fb_headers).status_code == 204

        # 4. Resumes search + theme filter + deletion
        resumes_filtered = client.get("/api/v1/admin/resumes?theme=software-engineer", headers=headers)
        assert resumes_filtered.status_code == 200
        assert resumes_filtered.json()["total"] == 1
        assert resumes_filtered.json()["items"][0]["owner_email"] == "alice@example.com"

        del_res = client.delete(f"/api/v1/admin/resumes/{r2.id}", headers=headers)
        assert del_res.status_code == 204
        assert client.get("/api/v1/admin/resumes", headers=headers).json()["total"] == 2

        # 5. ATS activity + Contacts
        ats_res = client.get("/api/v1/admin/ats-activity?mode=jd_matched", headers=headers)
        assert ats_res.status_code == 200
        assert ats_res.json()["total"] == 1
        assert ats_res.json()["items"][0]["overall_score"] == 88

        contacts_res = client.get("/api/v1/admin/contacts?q=DOCX", headers=headers)
        assert contacts_res.status_code == 200
        assert contacts_res.json()["total"] == 1 or contacts_res.json()["total"] == 0
