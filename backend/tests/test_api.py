from unittest.mock import patch
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.models.user import User


def _auth_header(token: str = "valid-test-token") -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_health_endpoint(client: TestClient) -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    body = response.json()
    assert body["service"] == "resumeai-api"
    assert body["status"] in {"ok", "degraded"}


def test_protected_endpoints_reject_missing_token(client: TestClient) -> None:
    assert client.get("/api/v1/auth/me").status_code == 401
    assert client.get("/api/v1/resumes").status_code == 401
    assert client.post("/api/v1/resumes", json={"title": "Test"}).status_code == 401
    assert (
        client.post(
            "/api/v1/contact",
            json={
                "name": "Jane",
                "email": "jane@example.com",
                "subject": "Help",
                "message": "Need help with resume export.",
            },
        ).status_code
        == 401
    )


def test_auth_me_provisions_and_links_legacy_user(
    client: TestClient, db_session: Session
) -> None:
    legacy_user = User(
        firebase_uid=None,
        email="legacy@example.com",
        full_name="Legacy User",
        auth_provider="legacy_supabase",
    )
    db_session.add(legacy_user)
    db_session.commit()

    claims = {
        "uid": "firebase-uid-legacy-1",
        "email": "legacy@example.com",
        "name": "Legacy User",
        "picture": "https://example.com/avatar.png",
        "firebase": {"sign_in_provider": "google.com"},
    }

    with patch("app.api.deps.verify_firebase_id_token", return_value=claims):
        res = client.get("/api/v1/auth/me", headers=_auth_header())

    assert res.status_code == 200
    data = res.json()
    assert data["email"] == "legacy@example.com"
    assert data["firebase_uid"] == "firebase-uid-legacy-1"
    assert data["resume_count"] == 0


def test_profile_update(client: TestClient) -> None:
    claims = {
        "uid": "firebase-uid-1",
        "email": "user1@example.com",
        "name": "User One",
        "firebase": {"sign_in_provider": "password"},
    }

    with patch("app.api.deps.verify_firebase_id_token", return_value=claims):
        me_res = client.get("/api/v1/auth/me", headers=_auth_header())
        assert me_res.status_code == 200

        patch_res = client.patch(
            "/api/v1/auth/profile",
            headers=_auth_header(),
            json={
                "full_name": "Updated Name",
                "avatar_url": "https://example.com/new.png",
                "app_theme": "midnight-sapphire",
            },
        )
        assert patch_res.status_code == 200
        assert patch_res.json()["full_name"] == "Updated Name"
        assert patch_res.json()["avatar_url"] == "https://example.com/new.png"
        assert patch_res.json()["app_theme"] == "midnight-sapphire"

        # Invalid theme id rejected
        bad_theme_res = client.patch(
            "/api/v1/auth/profile",
            headers=_auth_header(),
            json={"app_theme": "nonexistent-theme"},
        )
        assert bad_theme_res.status_code == 422


def test_resume_crud_and_ownership_isolation(client: TestClient) -> None:
    user1_claims = {
        "uid": "firebase-user-1",
        "email": "one@example.com",
        "name": "One",
        "firebase": {"sign_in_provider": "password"},
    }
    user2_claims = {
        "uid": "firebase-user-2",
        "email": "two@example.com",
        "name": "Two",
        "firebase": {"sign_in_provider": "google.com"},
    }

    with patch("app.api.deps.verify_firebase_id_token", return_value=user1_claims):
        create_res = client.post(
            "/api/v1/resumes",
            headers=_auth_header(),
            json={
                "title": "Backend Engineer Resume",
                "theme": "software-engineer",
                "data": {"name": "One", "skills": "Python, FastAPI"},
                "styling": {"customAccent": "#2563eb"},
            },
        )
        assert create_res.status_code == 201
        resume = create_res.json()
        resume_id = resume["id"]
        assert resume["title"] == "Backend Engineer Resume"

        list_res = client.get("/api/v1/resumes", headers=_auth_header())
        assert list_res.status_code == 200
        assert len(list_res.json()) == 1

        update_res = client.patch(
            f"/api/v1/resumes/{resume_id}",
            headers=_auth_header(),
            json={"title": "Staff Backend Resume", "last_ats_score": 88},
        )
        assert update_res.status_code == 200
        assert update_res.json()["title"] == "Staff Backend Resume"
        assert update_res.json()["last_ats_score"] == 88

        dup_res = client.post(
            f"/api/v1/resumes/{resume_id}/duplicate",
            headers=_auth_header(),
        )
        assert dup_res.status_code == 201
        assert dup_res.json()["title"] == "Staff Backend Resume (Copy)"

    # User 2 cannot read or delete User 1's resume
    with patch("app.api.deps.verify_firebase_id_token", return_value=user2_claims):
        assert client.get(f"/api/v1/resumes/{resume_id}", headers=_auth_header()).status_code == 404
        assert client.delete(f"/api/v1/resumes/{resume_id}", headers=_auth_header()).status_code == 404

    # User 1 can delete their own resume
    with patch("app.api.deps.verify_firebase_id_token", return_value=user1_claims):
        del_res = client.delete(f"/api/v1/resumes/{resume_id}", headers=_auth_header())
        assert del_res.status_code == 204
        assert client.get(f"/api/v1/resumes/{resume_id}", headers=_auth_header()).status_code == 404


def test_contact_submission(client: TestClient) -> None:
    claims = {
        "uid": "firebase-user-contact",
        "email": "contact@example.com",
        "name": "Contact User",
        "firebase": {"sign_in_provider": "password"},
    }
    with patch("app.api.deps.verify_firebase_id_token", return_value=claims):
        res = client.post(
            "/api/v1/contact",
            headers=_auth_header(),
            json={
                "name": "Contact User",
                "email": "contact@example.com",
                "subject": "Feedback",
                "message": "Love the new glassmorphism design!",
            },
        )
        assert res.status_code == 201
        assert res.json()["subject"] == "Feedback"
