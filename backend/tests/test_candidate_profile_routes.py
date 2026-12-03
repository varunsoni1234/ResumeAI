from unittest.mock import patch
from fastapi.testclient import TestClient

from app.core.rate_limit import rate_limiter
from app.schemas.portfolio import (
    ExtractedProjectItem,
    ExtractedResumeDraft,
    ExtractedSourceStatus,
    PortfolioExtractResponse,
)

_USER_A_CLAIMS = {
    "uid": "firebase-cand-a",
    "email": "ananya@example.com",
    "name": "Ananya Verma",
    "firebase": {"sign_in_provider": "password"},
}

_USER_B_CLAIMS = {
    "uid": "firebase-cand-b",
    "email": "rohit@example.com",
    "name": "Rohit Mehta",
    "firebase": {"sign_in_provider": "google.com"},
}


def _auth(tok: str = "tok") -> dict[str, str]:
    return {"Authorization": f"Bearer {tok}"}


def test_candidate_profile_requires_auth(client: TestClient) -> None:
    assert client.get("/api/v1/profile/candidate").status_code == 401
    assert client.put("/api/v1/profile/candidate", json={"full_name": "Test"}).status_code == 401
    assert client.post("/api/v1/profile/candidate/extract", json={"github": "https://github.com/octocat"}).status_code == 401


def test_candidate_profile_persistence_non_destructive_extract_and_isolation(client: TestClient) -> None:
    with patch("app.api.deps.verify_firebase_id_token", return_value=_USER_A_CLAIMS):
        init_res = client.get("/api/v1/profile/candidate", headers=_auth("a"))
        assert init_res.status_code == 200
        init_body = init_res.json()
        assert init_body["full_name"] == "Ananya Verma"
        assert init_body["email"] == "ananya@example.com"
        assert "John Doe" not in str(init_body)
        missing_keys = {m["field"] for m in init_body["missing_fields"]}
        assert "phone" in missing_keys
        assert "education" in missing_keys

        # User manually sets custom phone, full_name, headline, achievements
        upd_res = client.put(
            "/api/v1/profile/candidate",
            headers=_auth("a"),
            json={
                "full_name": "Ananya K. Verma",
                "headline": "Backend Systems Engineer",
                "phone": "+91 9825012345",
                "achievements": [{"title": "Winner - National Hackathon", "issuer": "DevFest", "year": "2024", "desc": ""}],
                "skills": ["Python"],
            },
        )
        assert upd_res.status_code == 200
        assert upd_res.json()["field_sources"]["full_name"] == "user"
        assert upd_res.json()["achievements"][0]["title"] == "Winner - National Hackathon"

        # Extraction merges projects/skills without overwriting user's full_name or phone
        fake_ext = PortfolioExtractResponse(
            sources=[
                ExtractedSourceStatus(
                    url="https://github.com/ananya",
                    platform="github",
                    status="extracted",
                    message="Extracted 1 project and 2 skills.",
                    items_found=3,
                )
            ],
            extracted=ExtractedResumeDraft(
                name="Someone From GitHub",
                email="public@github.dev",
                location="Ahmedabad, India",
                summary="Building distributed Python APIs and Docker tooling.",
                skills=["Python", "FastAPI", "Docker"],
                projects=[
                    ExtractedProjectItem(
                        name="Distributed Task Queue",
                        tech="Python, Redis",
                        desc="• Asynchronous job queue built with Redis.",
                        url="https://github.com/ananya/queue",
                    )
                ],
            ),
            warnings=[],
            errors=[],
        )
        with patch("app.services.portfolio_extractor.extract_portfolio", return_value=fake_ext):
            ext_res = client.post(
                "/api/v1/profile/candidate/extract",
                headers=_auth("a"),
                json={"github": "https://github.com/ananya", "overwrite_existing": False},
            )
        assert ext_res.status_code == 200
        ext_body = ext_res.json()
        # Manually entered full_name and phone remain intact; missing location/skills/projects populated
        assert ext_body["full_name"] == "Ananya K. Verma"
        assert ext_body["phone"] == "+91 9825012345"
        assert ext_body["location"] == "Ahmedabad, India"
        assert "FastAPI" in ext_body["skills"]
        assert len(ext_body["projects"]) == 1
        assert ext_body["links"]["github"] == "https://github.com/ananya"

    # Separate user MUST receive only their own isolated profile
    with patch("app.api.deps.verify_firebase_id_token", return_value=_USER_B_CLAIMS):
        user_b = client.get("/api/v1/profile/candidate", headers=_auth("b"))
        assert user_b.status_code == 200
        b_body = user_b.json()
        assert b_body["email"] == "rohit@example.com"
        assert b_body["phone"] is None
        assert b_body["projects"] == []
        assert b_body["achievements"] == []


def test_rate_limiter_enforces_429_and_retry_after(client: TestClient) -> None:
    rate_limiter.clear()
    rate_limiter.enforce_in_tests = True
    try:
        with patch("app.api.deps.verify_firebase_id_token", return_value=_USER_A_CLAIMS):
            # /contact bucket allows 10 req/min
            for _ in range(10):
                ok = client.post(
                    "/api/v1/contact",
                    headers=_auth("a"),
                    json={
                        "name": "Ananya",
                        "email": "ananya@example.com",
                        "subject": "Support Question",
                        "message": "Testing valid contact submission rate limit.",
                    },
                )
                assert ok.status_code == 201

            blocked = client.post(
                "/api/v1/contact",
                headers=_auth("a"),
                json={
                    "name": "Ananya",
                    "email": "ananya@example.com",
                    "subject": "Support Question",
                    "message": "This eleventh call within one minute must rate-limit.",
                },
            )
            assert blocked.status_code == 429
            assert "retry-after" in blocked.headers
    finally:
        rate_limiter.enforce_in_tests = False
        rate_limiter.clear()
