from unittest.mock import patch
from fastapi.testclient import TestClient

from app.services.ats_engine import evaluate_resume_ats
from app.schemas.ats import AtsWeightsConfig


_USER1_CLAIMS = {
    "uid": "firebase-ats-user-1",
    "email": "ats1@example.com",
    "name": "ATS User One",
    "firebase": {"sign_in_provider": "password"},
}

_USER2_CLAIMS = {
    "uid": "firebase-ats-user-2",
    "email": "ats2@example.com",
    "name": "ATS User Two",
    "firebase": {"sign_in_provider": "google.com"},
}


def _auth_header(token: str = "valid-token") -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _strong_swe_resume() -> dict:
    return {
        "name": "Jordan Lee",
        "email": "jordan.lee@example.com",
        "phone": "+1 415 555 0198",
        "location": "San Francisco, CA",
        "linkedin": "https://linkedin.com/in/jordanlee",
        "github": "https://github.com/jordanlee",
        "targetJobTitle": "Senior Backend Software Engineer",
        "summary": (
            "Senior Backend Engineer with 6+ years of experience designing distributed microservices, "
            "REST APIs, and scalable cloud platforms using Python, FastAPI, PostgreSQL, Docker, and AWS. "
            "Delivered sub-40ms p95 latency and led 99.99% reliable production deployments."
        ),
        "skills": "Python, FastAPI, PostgreSQL, Redis, Docker, Kubernetes, AWS, CI/CD, Git, Automated Testing",
        "experience": [
            {
                "company": "CloudScale Inc",
                "role": "Senior Software Engineer",
                "period": "2022 - Present",
                "desc": (
                    "• Architected FastAPI microservices handling 12,000 requests per second on AWS.\n"
                    "• Optimized PostgreSQL indexing and Redis caching, cutting cloud compute costs by 32%.\n"
                    "• Mentored 5 engineers and increased automated testing coverage from 64% to 94%."
                ),
            },
            {
                "company": "FinServe Tech",
                "role": "Software Engineer",
                "period": "2019 - 2022",
                "desc": (
                    "• Built CI/CD pipelines with Docker and GitHub Actions, reducing deployment failures by 70%.\n"
                    "• Implemented event-driven billing workflows serving 250,000 users."
                ),
            },
        ],
        "projects": [
            {
                "name": "Distributed Queue Worker",
                "tech": "Python, Redis, Docker",
                "desc": "• Engineered fault-tolerant worker pool processing 2M daily jobs.",
            }
        ],
        "education": [
            {"school": "UC Berkeley", "degree": "B.S. Computer Science", "year": "2019"}
        ],
        "certifications": [
            {"name": "AWS Certified Solutions Architect", "issuer": "Amazon", "year": "2023"}
        ],
    }


def _finance_resume() -> dict:
    return {
        "name": "Priya Sharma",
        "email": "priya.sharma@example.com",
        "phone": "+1 212 555 0144",
        "location": "New York, NY",
        "linkedin": "https://linkedin.com/in/priyasharma",
        "targetJobTitle": "Senior Financial Analyst",
        "summary": (
            "Corporate finance professional with 5+ years specializing in FP&A, financial modeling, "
            "budgeting, forecasting, GAAP reporting, and variance analysis across enterprise SaaS divisions."
        ),
        "skills": "Financial Modeling, FP&A, GAAP, Excel, Budgeting, Forecasting, Variance Analysis, SAP, Auditing",
        "experience": [
            {
                "company": "Apex Capital",
                "role": "Senior Financial Analyst",
                "period": "2021 - Present",
                "desc": (
                    "• Built driver-based 3-statement financial models guiding $85M annual operating budgets.\n"
                    "• Led monthly P&L variance analysis and automated SAP reporting, saving 18 hours per month."
                ),
            }
        ],
        "projects": [],
        "education": [
            {"school": "NYU Stern", "degree": "B.S. Finance & Accounting", "year": "2020"}
        ],
    }


def test_ats_endpoints_require_auth(client: TestClient) -> None:
    assert client.get("/api/v1/ats/weights").status_code == 401
    assert client.get("/api/v1/ats/history").status_code == 401
    assert client.post("/api/v1/ats/evaluate", json={"resume_data": {}}).status_code == 401


def test_ats_multi_role_accuracy_and_jd_alignment() -> None:
    swe_jd = """
    Seeking a Senior Backend Engineer skilled in Python, FastAPI, PostgreSQL, Docker, Kubernetes,
    AWS, Redis, CI/CD pipelines, and automated testing to architect scalable microservices.
    """
    swe_strong = evaluate_resume_ats(_strong_swe_resume(), "Senior Software Engineer", swe_jd)
    finance_on_swe_jd = evaluate_resume_ats(_finance_resume(), "Senior Software Engineer", swe_jd)

    assert swe_strong.overall_score >= 78
    assert swe_strong.mode == "jd_matched"
    assert swe_strong.tfidf_cosine_similarity > finance_on_swe_jd.tfidf_cosine_similarity
    assert swe_strong.overall_score > finance_on_swe_jd.overall_score + 20
    assert "Python" in swe_strong.matched_keywords
    assert "FastAPI" in swe_strong.matched_keywords
    assert sum(c.score for c in swe_strong.categories) == swe_strong.overall_score

    # Non-tech role scoring should evaluate Finance skills accurately against a Finance JD
    finance_jd = """
    Looking for a Senior FP&A Financial Analyst with deep expertise in financial modeling, GAAP,
    budgeting, forecasting, variance analysis, P&L management, SAP, and Excel.
    """
    finance_match = evaluate_resume_ats(_finance_resume(), "Senior Financial Analyst", finance_jd)
    assert finance_match.overall_score >= 72
    assert "Financial Modeling" in finance_match.matched_keywords
    assert "GAAP" in finance_match.matched_keywords


def test_ats_anti_stuffing_blocks_duplicate_keyword_inflation() -> None:
    baseline = {
        "name": "Alex Kim",
        "email": "alex@example.com",
        "phone": "555-234-5678",
        "location": "Austin, TX",
        "summary": "Developer with Python, Docker, and SQL experience.",
        "skills": "Python, Docker, SQL",
        "experience": [
            {"company": "Startup", "role": "Developer", "period": "2023", "desc": "Built Python and Docker services."}
        ],
        "education": [{"school": "State Univ", "degree": "B.S.", "year": "2023"}],
    }
    stuffed = dict(baseline)
    stuffed["skills"] = ", ".join(["Python"] * 25 + ["Docker"] * 15 + ["SQL"])
    stuffed["summary"] = "Python " * 30 + "Docker " * 15 + "Developer with SQL knowledge."

    jd = "Looking for an engineer with Python, Docker, Kubernetes, AWS, PostgreSQL, and Redis."

    clean_eval = evaluate_resume_ats(baseline, "Software Engineer", jd)
    stuffed_eval = evaluate_resume_ats(stuffed, "Software Engineer", jd)

    assert len(stuffed_eval.stuffed_keywords) >= 1
    assert len(stuffed_eval.warnings) >= 1
    assert stuffed_eval.categories[0].score == clean_eval.categories[0].score
    assert stuffed_eval.categories[-1].score < clean_eval.categories[-1].score
    assert stuffed_eval.overall_score <= clean_eval.overall_score


def test_ats_html_jd_sanitization_and_sparse_resume() -> None:
    html_jd = """
    <div class="job-post">
      <script>window.track=true;</script>
      <style>.hidden{display:none;}</style>
      <h2>Data Scientist</h2>
      <p>Requirements: <b>Python</b>, <b>scikit-learn</b>, <b>SQL</b>, Pandas, NLP.</p>
    </div>
    """
    sparse = {
        "name": "",
        "email": "not-an-email",
        "summary": "Hard worker",
        "skills": "",
        "experience": [],
        "education": [],
    }
    result = evaluate_resume_ats(sparse, "Data Scientist", html_jd)
    assert result.overall_score < 30
    assert result.readiness_band == "Needs Work"
    assert "Python" in result.missing_keywords
    assert "scikit-learn" in result.missing_keywords
    assert "script" not in [k.lower() for k in result.missing_keywords]
    assert len(result.recommendations) >= 3


def test_ats_configurable_weights_sum_to_100() -> None:
    custom = AtsWeightsConfig(
        keyword_matching=30,
        jd_relevance=10,
        skills=10,
        experience=30,
        education=10,
        structure_readability=10,
    )
    res = evaluate_resume_ats(_strong_swe_resume(), "Backend Engineer", None, weights_override=custom)
    assert res.mode == "role_baseline"
    assert sum(res.weights_used.values()) == 100
    assert sum(c.max_score for c in res.categories) == 100
    assert sum(c.score for c in res.categories) == res.overall_score


def test_ats_api_persists_history_updates_resume_and_isolates_users(client: TestClient) -> None:
    swe_payload = _strong_swe_resume()

    with patch("app.api.deps.verify_firebase_id_token", return_value=_USER1_CLAIMS):
        # 1. Evaluate unsaved draft (resume_id = None -> validates migration 0003)
        draft_res = client.post(
            "/api/v1/ats/evaluate",
            headers=_auth_header(),
            json={
                "resume_data": swe_payload,
                "target_role": "Backend Engineer",
                "job_description": "Seeking Python FastAPI PostgreSQL AWS Docker engineer with Kubernetes experience.",
                "save_history": True,
            },
        )
        assert draft_res.status_code == 200
        draft_body = draft_res.json()
        assert draft_body["evaluation_id"] is not None
        assert draft_body["overall_score"] >= 75

        # 2. Create resume & evaluate linked to resume_id
        create_res = client.post(
            "/api/v1/resumes",
            headers=_auth_header(),
            json={"title": "Main SWE Resume", "theme": "software-engineer", "data": swe_payload},
        )
        assert create_res.status_code == 201
        resume_id = create_res.json()["id"]

        linked_res = client.post(
            "/api/v1/ats/evaluate",
            headers=_auth_header(),
            json={
                "resume_id": resume_id,
                "resume_data": swe_payload,
                "target_role": "Senior Software Engineer",
                "job_description": "Python FastAPI PostgreSQL AWS Docker CI/CD engineer.",
                "save_history": True,
            },
        )
        assert linked_res.status_code == 200
        linked_score = linked_res.json()["overall_score"]

        # Verify Resume.last_ats_score updated in DB
        fetched_resume = client.get(f"/api/v1/resumes/{resume_id}", headers=_auth_header())
        assert fetched_resume.status_code == 200
        assert fetched_resume.json()["last_ats_score"] == linked_score

        # Verify history endpoint
        hist_res = client.get("/api/v1/ats/history", headers=_auth_header())
        assert hist_res.status_code == 200
        assert len(hist_res.json()) == 2

    # User 2 must not be able to evaluate User 1's resume_id or see User 1's history
    with patch("app.api.deps.verify_firebase_id_token", return_value=_USER2_CLAIMS):
        forbidden_eval = client.post(
            "/api/v1/ats/evaluate",
            headers=_auth_header(),
            json={"resume_id": resume_id, "resume_data": swe_payload},
        )
        assert forbidden_eval.status_code == 404

        user2_hist = client.get("/api/v1/ats/history", headers=_auth_header())
        assert user2_hist.status_code == 200
        assert len(user2_hist.json()) == 0


def test_ats_score_separation_ml_metrics_and_resume_file_parsing(client: TestClient) -> None:
    from app.services.export_pdf import generate_pdf_bytes
    from app.services.export_docx import generate_docx_bytes

    swe = _strong_swe_resume()

    # Without JD: job_match_score MUST be None cleanly (no misleading job match!)
    no_jd = evaluate_resume_ats(swe, "Senior Software Engineer", None)
    assert no_jd.mode == "role_baseline"
    assert no_jd.job_match_score is None
    assert 0 <= no_jd.general_quality_score <= 100
    assert 0 <= no_jd.parsing_compatibility_score <= 100

    # With structured JD containing Required & Preferred sections:
    structured_jd = (
        "Seeking Senior Backend Python Engineer with 5+ years of experience. "
        "Required: Python, FastAPI, PostgreSQL, Docker, AWS. "
        "Preferred Skills: Terraform, GraphQL, Apache Kafka."
    )
    with_jd = evaluate_resume_ats(swe, "Senior Software Engineer", structured_jd)
    assert with_jd.mode == "jd_matched"
    assert with_jd.job_match_score is not None
    assert "Python" in with_jd.required_skills_matched
    assert "Terraform" in with_jd.preferred_skills_missing
    assert "CloudScale Inc" in with_jd.extracted_entities["organizations"]
    assert with_jd.ml_assessment["predicted_score"] is not None
    for rec in with_jd.recommendations:
        assert "add verified experience" not in rec.detail.lower()

    # ML metrics & PDF/DOCX file parsing endpoints
    with patch("app.api.deps.verify_firebase_id_token", return_value=_USER1_CLAIMS):
        ml_res = client.get("/api/v1/ats/ml-info", headers=_auth_header())
        assert ml_res.status_code == 200
        ml_json = ml_res.json()
        assert ml_json["dataset_rows"] == 60
        assert ml_json["cv_folds"] == 5
        assert 0.0 <= ml_json["holdout_accuracy"] <= 1.0

        pdf_bytes = generate_pdf_bytes("classic", swe)
        pdf_up = client.post(
            "/api/v1/ats/parse-resume",
            headers=_auth_header(),
            files={"file": ("jordan_resume.pdf", pdf_bytes, "application/pdf")},
            data={"target_role": "Backend Engineer", "job_description": structured_jd, "run_ats_check": "true"},
        )
        assert pdf_up.status_code == 200
        pdf_body = pdf_up.json()
        assert pdf_body["file_type"] == "pdf"
        assert pdf_body["parsed_resume"]["email"] == "jordan.lee@example.com"
        assert pdf_body["ats_evaluation"]["job_match_score"] is not None

        docx_bytes = generate_docx_bytes("modern", swe)
        docx_up = client.post(
            "/api/v1/ats/parse-resume",
            headers=_auth_header(),
            files={"file": ("jordan_resume.docx", docx_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
            data={"run_ats_check": "false"},
        )
        assert docx_up.status_code == 200
        assert docx_up.json()["file_type"] == "docx"

        bad_up = client.post(
            "/api/v1/ats/parse-resume",
            headers=_auth_header(),
            files={"file": ("spoofed.pdf", b"not actually a pdf file", "application/pdf")},
        )
        assert bad_up.status_code == 400
