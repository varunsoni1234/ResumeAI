from types import SimpleNamespace
from unittest.mock import MagicMock, patch
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.schemas.portfolio import (
    ExtractedProjectItem,
    ExtractedResumeDraft,
    ExtractedSourceStatus,
    PortfolioExtractResponse,
)
from app.services.resume_generator import recommend_theme_for_role


_TEST_CLAIMS = {
    "uid": "firebase-gen-user",
    "email": "gen@example.com",
    "name": "Generator User",
    "firebase": {"sign_in_provider": "password"},
}


def _auth_header() -> dict[str, str]:
    return {"Authorization": "Bearer test-token"}


def test_generate_endpoint_requires_auth_and_validates_role(client: TestClient) -> None:
    assert (
        client.post(
            "/api/v1/resumes/generate",
            json={"target_role": "Backend Engineer", "resume_data": {}},
        ).status_code
        == 401
    )

    with patch("app.api.deps.verify_firebase_id_token", return_value=_TEST_CLAIMS):
        bad = client.post(
            "/api/v1/resumes/generate",
            headers=_auth_header(),
            json={"target_role": "A", "resume_data": {}},
        )
        assert bad.status_code == 422


def test_role_template_recommendations() -> None:
    assert recommend_theme_for_role("Senior Data Scientist", "technical") == "data-scientist"
    assert recommend_theme_for_role("FP&A Finance Manager", "technical") == "finance-accounting"
    assert recommend_theme_for_role("Growth Marketing Lead", "technical") == "marketing-sales"
    assert recommend_theme_for_role("Backend Intern", "fresher") == "fresher"
    assert recommend_theme_for_role("VP Engineering", "executive") == "management-executive"
    assert recommend_theme_for_role("Research Fellow", "academic") == "academic-research"


def test_end_to_end_generation_combines_portfolio_nlp_gemini_and_ats(client: TestClient) -> None:
    fake_portfolio = PortfolioExtractResponse(
        sources=[
            ExtractedSourceStatus(
                url="https://github.com/datajane",
                platform="github",
                status="extracted",
                message="Extracted 1 project and 3 skills.",
                items_found=4,
            )
        ],
        extracted=ExtractedResumeDraft(
            name="Jane Analyst",
            location="Boston, MA",
            skills=["Python", "scikit-learn", "SQL"],
            projects=[
                ExtractedProjectItem(
                    name="Churn Predictor",
                    tech="Python, scikit-learn",
                    desc="• Built predictive churn classifier achieving 89% F1.",
                )
            ],
        ),
        ai_refined=False,
        warnings=[],
    )

    mock_gemini_client = MagicMock()
    mock_gemini_client.models.generate_content.return_value = SimpleNamespace(
        parsed=None,
        text="""{
            "summary": "Data Scientist skilled in Python, scikit-learn, and SQL building predictive ML models.",
            "skills": "Python, scikit-learn, SQL, Pandas",
            "experience": [
                {
                    "company": "Analytics Co",
                    "role": "Data Analyst",
                    "period": "2022 - Present",
                    "desc": "• Engineered SQL ETL jobs and Python predictive scoring pipelines reducing churn by 14%."
                }
            ],
            "projects": [
                {
                    "name": "Churn Predictor",
                    "tech": "Python, scikit-learn",
                    "desc": "• Built and evaluated customer churn classifier using scikit-learn."
                }
            ],
            "education": [{"school": "MIT", "degree": "B.S. Data Science", "year": "2022"}],
            "tailoring_highlights": ["Aligned experience bullets with Python and scikit-learn requirements."]
        }""",
    )

    test_settings = Settings(GEMINI_API_KEY="AQ.mock-key", GEMINI_MODEL="gemini-3.5-flash-lite")

    with (
        patch("app.api.deps.verify_firebase_id_token", return_value=_TEST_CLAIMS),
        patch("app.services.resume_generator.get_settings", return_value=test_settings),
        patch("app.services.gemini_service.get_settings", return_value=test_settings),
        patch("app.services.gemini_service.genai.Client", return_value=mock_gemini_client),
        patch("app.services.portfolio_extractor.extract_portfolio", return_value=fake_portfolio),
    ):
        res = client.post(
            "/api/v1/resumes/generate",
            headers=_auth_header(),
            json={
                "target_role": "Senior Data Scientist",
                "job_description": "Seeking a Data Scientist with Python, scikit-learn, SQL, and Pandas experience.",
                "github": "https://github.com/datajane",
                "resume_data": {
                    "email": "jane@example.com",
                    "phone": "+1 617 555 0100",
                    "skills": "Pandas",
                    "experience": [
                        {
                            "company": "Analytics Co",
                            "role": "Data Analyst",
                            "period": "2022 - Present",
                            "desc": "worked on sql and python scoring scripts reducing churn by 14%",
                        }
                    ],
                    "education": [{"school": "MIT", "degree": "B.S. Data Science", "year": "2022"}],
                },
            },
        )

    assert res.status_code == 200
    body = res.json()
    assert body["source"] == "gemini"
    assert body["recommended_theme"] == "data-scientist"
    assert body["generated_resume"]["name"] == "Jane Analyst"
    assert "scikit-learn" in body["generated_resume"]["skills"]
    assert len(body["extraction_sources"]) == 1
    assert body["ats_evaluation"] is not None
    assert body["ats_evaluation"]["overall_score"] >= 70


def test_generation_anti_hallucination_and_deterministic_fallback(client: TestClient) -> None:
    empty_key_settings = Settings(GEMINI_API_KEY="")
    with (
        patch("app.api.deps.verify_firebase_id_token", return_value=_TEST_CLAIMS),
        patch("app.services.resume_generator.get_settings", return_value=empty_key_settings),
        patch("app.services.gemini_service.get_settings", return_value=empty_key_settings),
    ):
        res = client.post(
            "/api/v1/resumes/generate",
            headers=_auth_header(),
            json={
                "target_role": "Backend Engineer",
                "job_description": "Must know Python, FastAPI, PostgreSQL, and Docker.",
                "include_portfolio_extraction": False,
                "resume_data": {
                    "name": "Sam Lee",
                    "email": "sam@example.com",
                    "skills": "HTML, FastAPI, Docker, Painting, Python",
                    "experience": [],
                    "projects": [],
                    "education": [],
                },
            },
        )

    assert res.status_code == 200
    body = res.json()
    assert body["source"] == "fallback"
    assert body["generated_resume"]["experience"] == []
    # JD-matched skills must be prioritized at front in fallback mode
    assert body["generated_resume"]["skills"].startswith("FastAPI, Docker, Python")
    assert any("No prior work experience" in w for w in body["warnings"])

    # Even if Gemini returns hallucinated experience when input was empty, service strips ungrounded additions
    hallucinating_client = MagicMock()
    hallucinating_client.models.generate_content.return_value = SimpleNamespace(
        parsed=None,
        text='{"summary": "Backend engineer.", "skills": "Python", "experience": [{"company": "FakeCorp", "role": "CTO", "period": "2020", "desc": "Fake"}], "projects": [], "education": [], "tailoring_highlights": []}',
    )
    active_settings = Settings(GEMINI_API_KEY="AQ.mock", GEMINI_MODEL="gemini-3.5-flash-lite")

    with (
        patch("app.api.deps.verify_firebase_id_token", return_value=_TEST_CLAIMS),
        patch("app.services.resume_generator.get_settings", return_value=active_settings),
        patch("app.services.gemini_service.get_settings", return_value=active_settings),
        patch("app.services.gemini_service.genai.Client", return_value=hallucinating_client),
    ):
        guarded = client.post(
            "/api/v1/resumes/generate",
            headers=_auth_header(),
            json={
                "target_role": "Backend Engineer",
                "include_portfolio_extraction": False,
                "resume_data": {"name": "Sam Lee", "experience": []},
            },
        )

    assert guarded.status_code == 200
    assert guarded.json()["generated_resume"]["experience"] == []


def test_full_acceptance_github_to_generation_to_ats_to_pdf_and_docx_without_sample_leakage(
    client: TestClient,
) -> None:
    """
    End-to-end acceptance workflow verifying that leftover John Doe sample data is scrubbed,
    real GitHub extraction drives synthesis, Python calculates separated ATS scores, and PDF/DOCX export succeeds.
    """
    fake_github_profile = PortfolioExtractResponse(
        sources=[
            ExtractedSourceStatus(
                url="https://github.com/realcandidate",
                platform="github",
                status="extracted",
                message="Extracted 2 repos and 5 skills from @realcandidate.",
                items_found=7,
            )
        ],
        extracted=ExtractedResumeDraft(
            name="Varun Soni",
            username="realcandidate",
            email="varun@realcandidate.dev",
            location="Ahmedabad, India",
            summary="Full-stack Python & React builder focused on scalable APIs.",
            skills=["Python", "FastAPI", "React", "TypeScript", "Docker"],
            projects=[
                ExtractedProjectItem(
                    name="ResumeAI Platform",
                    tech="Python, FastAPI, React, scikit-learn",
                    desc="• Built ATS analyzer and resume generation workflows.",
                )
            ],
        ),
        warnings=[],
        errors=[],
    )

    mock_gemini = MagicMock()
    mock_gemini.models.generate_content.return_value = SimpleNamespace(
        parsed=None,
        text="""{
            "headline": "Full-Stack Python & FastAPI Developer",
            "summary": "Backend and full-stack builder proficient in Python, FastAPI, React, TypeScript, and Docker.",
            "skills": "Python, FastAPI, React, TypeScript, Docker, KubernetesHallucinated",
            "experience": [],
            "projects": [
                {
                    "name": "ResumeAI Platform",
                    "tech": "Python, FastAPI, React, scikit-learn",
                    "desc": "• Engineered ATS compatibility engine and FastAPI microservices using Python and React."
                }
            ],
            "education": [{"school": "Hallucinated University", "degree": "PhD", "year": "2025"}],
            "achievements": [],
            "tailoring_highlights": ["Aligned summary and ResumeAI project with FastAPI and Python."]
        }""",
    )
    active_settings = Settings(GEMINI_API_KEY="AQ.mock", GEMINI_MODEL="gemini-3.5-flash-lite")

    with (
        patch("app.api.deps.verify_firebase_id_token", return_value=_TEST_CLAIMS),
        patch("app.services.resume_generator.get_settings", return_value=active_settings),
        patch("app.services.gemini_service.get_settings", return_value=active_settings),
        patch("app.services.gemini_service.genai.Client", return_value=mock_gemini),
        patch("app.services.portfolio_extractor.extract_portfolio", return_value=fake_github_profile),
    ):
        gen_res = client.post(
            "/api/v1/resumes/generate",
            headers=_auth_header(),
            json={
                "target_role": "Backend Software Intern",
                "resume_type": "internship",
                "tone": "fresher",
                "github": "https://github.com/realcandidate",
                # Simulate leftover John Doe placeholder fields from an unedited client form
                "resume_data": {
                    "name": "John Doe",
                    "email": "john.doe@example.com",
                    "phone": "+1 (555) 234-5678",
                    "experience": [{"company": "Google Cloud", "role": "Senior Software Engineer", "period": "2022", "desc": "Sample"}],
                },
                "include_portfolio_extraction": True,
                "run_ats_check": True,
            },
        )
        assert gen_res.status_code == 200
        body = gen_res.json()
        gen_resume = body["generated_resume"]
        assert gen_resume["name"] == "Varun Soni"
        assert "John Doe" not in str(gen_resume)
        assert "Google Cloud" not in str(gen_resume)
        # Hallucinated ungrounded skill and hallucinated education must NOT leak through!
        assert "KubernetesHallucinated" not in gen_resume["skills"]
        assert gen_resume["education"] == []
        assert body["recommended_theme"] == "fresher"
        assert body["headline"] == "Full-Stack Python & FastAPI Developer"
        assert body["ats_evaluation"]["job_match_score"] is None
        assert len(body["missing_info_prompts"]) >= 1

        # Verify PDF and DOCX export work directly using the generated resume payload
        pdf_res = client.post(
            "/api/v1/export/pdf",
            headers=_auth_header(),
            json={"title": "Varun Soni Intern", "theme": body["recommended_theme"], "data": gen_resume},
        )
        assert pdf_res.status_code == 200
        assert pdf_res.content.startswith(b"%PDF")

        docx_res = client.post(
            "/api/v1/export/docx",
            headers=_auth_header(),
            json={"title": "Varun Soni Intern", "theme": body["recommended_theme"], "data": gen_resume},
        )
        assert docx_res.status_code == 200
        assert docx_res.content.startswith(b"PK")
