from types import SimpleNamespace
from unittest.mock import MagicMock, patch
from fastapi.testclient import TestClient

from app.core.config import Settings


_TEST_CLAIMS = {
    "uid": "firebase-ai-test-user",
    "email": "aitest@example.com",
    "name": "AI Tester",
    "firebase": {"sign_in_provider": "password"},
}


def _auth_header() -> dict[str, str]:
    return {"Authorization": "Bearer test-token"}


def test_ai_endpoints_require_authentication(client: TestClient) -> None:
    assert client.get("/api/v1/ai/status").status_code == 401
    assert client.post("/api/v1/ai/enhance-bullet", json={"text": "Built APIs"}).status_code == 401
    assert client.post("/api/v1/ai/generate-summary", json={"target_role": "Backend Engineer"}).status_code == 401
    assert (
        client.post(
            "/api/v1/ai/analyze-jd",
            json={"job_description": "Seeking a Senior Python FastAPI engineer with PostgreSQL experience."},
        ).status_code
        == 401
    )
    assert client.post("/api/v1/ai/improve-resume", json={"resume_data": {}}).status_code == 401
    assert client.post("/api/v1/ai/rewrite-resume", json={"resume_data": {}}).status_code == 401


def test_ai_status_never_exposes_api_key(client: TestClient) -> None:
    test_settings = Settings(GEMINI_API_KEY="AQ.secret-should-never-leak", GEMINI_MODEL="gemini-3.5-flash-lite")
    with (
        patch("app.api.deps.verify_firebase_id_token", return_value=_TEST_CLAIMS),
        patch("app.services.gemini_service.get_settings", return_value=test_settings),
    ):
        res = client.get("/api/v1/ai/status", headers=_auth_header())

    assert res.status_code == 200
    body = res.json()
    assert body["gemini_configured"] is True
    assert body["primary_model"] == "gemini-3.5-flash-lite"
    assert "secret-should-never-leak" not in res.text


def test_ai_graceful_fallback_when_key_missing(client: TestClient) -> None:
    empty_settings = Settings(GEMINI_API_KEY="")
    with (
        patch("app.api.deps.verify_firebase_id_token", return_value=_TEST_CLAIMS),
        patch("app.services.gemini_service.get_settings", return_value=empty_settings),
    ):
        bullet_res = client.post(
            "/api/v1/ai/enhance-bullet",
            headers=_auth_header(),
            json={"text": "worked on REST API endpoints", "role": "Software Engineer"},
        )
        assert bullet_res.status_code == 200
        bullet_data = bullet_res.json()
        assert bullet_data["source"] == "fallback"
        assert bullet_data["model_used"] is None
        assert "• Engineered REST API endpoints." in bullet_data["enhanced_text"]
        assert len(bullet_data["warnings"]) >= 1

        summary_res = client.post(
            "/api/v1/ai/generate-summary",
            headers=_auth_header(),
            json={"target_role": "Data Engineer", "skills": "Python, SQL, Spark", "years_experience": 4},
        )
        assert summary_res.status_code == 200
        assert summary_res.json()["source"] == "fallback"
        assert len(summary_res.json()["options"]) == 3

        jd_res = client.post(
            "/api/v1/ai/analyze-jd",
            headers=_auth_header(),
            json={
                "target_role": "Backend Engineer",
                "job_description": (
                    "Looking for a Senior Backend Engineer skilled in Python, FastAPI, PostgreSQL, Docker, and Kubernetes. "
                    "Preferred: Redis and Terraform."
                ),
            },
        )
        assert jd_res.status_code == 200
        jd_body = jd_res.json()
        assert jd_body["source"] == "fallback"
        assert "Python" in jd_body["required_skills"]
        assert "Redis" in jd_body["preferred_skills"]

        improve_res = client.post(
            "/api/v1/ai/improve-resume",
            headers=_auth_header(),
            json={
                "target_role": "Backend Engineer",
                "resume_data": {"summary": "", "skills": "Python", "experience": [{"role": "Dev", "desc": "Built APIs"}]},
                "job_description": "Must know Python, FastAPI, Docker, PostgreSQL, and AWS.",
            },
        )
        assert improve_res.status_code == 200
        improve_body = improve_res.json()
        assert improve_body["source"] == "fallback"
        assert any(s["section"] == "summary" for s in improve_body["suggestions"])
        assert "Docker" in improve_body["priority_keywords"]

        rewrite_res = client.post(
            "/api/v1/ai/rewrite-resume",
            headers=_auth_header(),
            json={
                "target_role": "Backend Engineer",
                "resume_data": {
                    "summary": "",
                    "skills": "Python, FastAPI",
                    "experience": [{"role": "Engineer", "company": "Acme", "desc": "built internal services"}],
                    "projects": [{"name": "API Gateway", "desc": "fixed slow queries"}],
                },
            },
        )
        assert rewrite_res.status_code == 200
        rewrite_body = rewrite_res.json()
        assert rewrite_body["source"] == "fallback"
        assert rewrite_body["experience_rewrites"][0]["rewritten_desc"].startswith("• Developed")
        assert rewrite_body["project_rewrites"][0]["rewritten_desc"].startswith("• Diagnosed and resolved")


def test_ai_gemini_structured_success_and_error_fallback(client: TestClient) -> None:
    test_settings = Settings(
        GEMINI_API_KEY="AQ.test-key",
        GEMINI_MODEL="gemini-3.5-flash-lite",
        GEMINI_FALLBACK_MODELS="gemini-3.5-flash-lite",
    )

    mock_client = MagicMock()
    mock_client.models.generate_content.return_value = SimpleNamespace(
        parsed=None,
        text='```json\n{"enhanced_text": "• Architected resilient FastAPI microservices serving production traffic.", "improvements_made": ["Used stronger verb"]}\n```',
    )

    with (
        patch("app.api.deps.verify_firebase_id_token", return_value=_TEST_CLAIMS),
        patch("app.services.gemini_service.get_settings", return_value=test_settings),
        patch("app.services.gemini_service.genai.Client", return_value=mock_client),
    ):
        ok_res = client.post(
            "/api/v1/ai/enhance-bullet",
            headers=_auth_header(),
            json={"text": "worked on microservices", "role": "Software Engineer"},
        )

    assert ok_res.status_code == 200
    assert ok_res.json()["source"] == "gemini"
    assert ok_res.json()["model_used"] == "gemini-3.5-flash-lite"
    assert "Architected resilient FastAPI microservices" in ok_res.json()["enhanced_text"]

    # Simulate malformed JSON / exception from Gemini -> must gracefully fall back instead of 500
    failing_client = MagicMock()
    failing_client.models.generate_content.side_effect = RuntimeError("Socket timeout")

    with (
        patch("app.api.deps.verify_firebase_id_token", return_value=_TEST_CLAIMS),
        patch("app.services.gemini_service.get_settings", return_value=test_settings),
        patch("app.services.gemini_service.genai.Client", return_value=failing_client),
    ):
        fallback_res = client.post(
            "/api/v1/ai/enhance-bullet",
            headers=_auth_header(),
            json={"text": "helped team ship API"},
        )

    assert fallback_res.status_code == 200
    assert fallback_res.json()["source"] == "fallback"
    assert len(fallback_res.json()["warnings"]) == 1


def test_ai_validation_errors(client: TestClient) -> None:
    with patch("app.api.deps.verify_firebase_id_token", return_value=_TEST_CLAIMS):
        assert client.post("/api/v1/ai/enhance-bullet", headers=_auth_header(), json={"text": ""}).status_code == 422
        assert (
            client.post("/api/v1/ai/analyze-jd", headers=_auth_header(), json={"job_description": "Too short"}).status_code
            == 422
        )
