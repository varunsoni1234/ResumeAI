from io import BytesIO
from unittest.mock import patch
from docx import Document
from fastapi.testclient import TestClient
from pypdf import PdfReader

from app.services.export_docx import generate_docx_bytes
from app.services.export_pdf import generate_pdf_bytes

_PRIMARY_THEMES = [
    "classic",
    "modern",
    "software-engineer",
    "data-scientist",
    "marketing-sales",
    "finance-accounting",
    "fresher",
    "creative-design",
    "management-executive",
    "academic-research",
    "classic-academic",
]

_USER1_CLAIMS = {
    "uid": "firebase-export-u1",
    "email": "exp1@example.com",
    "name": "Export User 1",
    "firebase": {"sign_in_provider": "password"},
}

_USER2_CLAIMS = {
    "uid": "firebase-export-u2",
    "email": "exp2@example.com",
    "name": "Export User 2",
    "firebase": {"sign_in_provider": "google.com"},
}


def _auth_header(token: str = "valid-token") -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def _extract_docx_all_text(docx_bytes: bytes) -> str:
    doc = Document(BytesIO(docx_bytes))
    chunks: list[str] = [p.text for p in doc.paragraphs if p.text]
    for tbl in doc.tables:
        for row in tbl.rows:
            for cell in row.cells:
                chunks.extend(p.text for p in cell.paragraphs if p.text)
    return "\n".join(chunks)


def _sample_resume() -> dict:
    return {
        "name": "Sebastián Ramírez & Co",
        "targetJobTitle": "Staff Systems Engineer",
        "email": "sebastian@example.com",
        "phone": "+1 415 555 0199",
        "location": "San Francisco, CA",
        "linkedin": "https://linkedin.com/in/sebastian",
        "github": "https://github.com/sebastian",
        "summary": "Distributed systems leader building R&D pipelines <10ms latency & 99.99% SLA.",
        "skills": "Python, FastAPI, PostgreSQL, Docker, Kubernetes, AWS, Redis, GraphQL",
        "experience": [
            {
                "company": "CloudCore Systems",
                "role": "Staff Engineer",
                "period": "2022 - Present",
                "desc": "• Architected streaming API gateway serving 50K req/sec.\n• Reduced database cost by 35%.",
            }
        ],
        "projects": [
            {
                "name": "Vector Search Index",
                "tech": "Python, Redis",
                "desc": "• Built sub-15ms vector retrieval service.",
            }
        ],
        "education": [
            {"school": "UC Berkeley", "degree": "B.S. Computer Science", "year": "2018"}
        ],
        "certifications": [
            {"name": "AWS Solutions Architect", "issuer": "Amazon", "year": "2023"}
        ],
        "languages": [
            {"language": "English", "proficiency": "Native"},
            {"language": "Spanish", "proficiency": "Fluent"},
        ],
    }


def _dense_multipage_resume() -> dict:
    exp = [
        {
            "company": f"EnterpriseCorp-{i}",
            "role": f"RoleTitleMarker-{i}",
            "period": f"201{i} - 202{i}",
            "desc": "\n".join(
                f"• Delivered measurable scaling initiative #{b} improving throughput by {20 + b}% across distributed clusters."
                for b in range(1, 5)
            ),
        }
        for i in range(1, 9)
    ]
    projects = [
        {
            "name": f"ProjectMarker-{p}",
            "tech": "Python, FastAPI, Docker, PostgreSQL",
            "desc": f"• Designed resilient service #{p} supporting high-concurrency production workloads.",
        }
        for p in range(1, 6)
    ]
    return {
        **_sample_resume(),
        "skills": ", ".join(f"SkillItem-{i}" for i in range(1, 22)),
        "experience": exp,
        "projects": projects,
        "customSections": [
            {"id": "pub1", "title": "Publications", "content": "• Distributed Caching at Scale (2024)"}
        ],
    }


def test_export_endpoints_require_auth(client: TestClient) -> None:
    assert client.post("/api/v1/export/pdf", json={"title": "R", "theme": "classic", "data": {}}).status_code == 401
    assert client.post("/api/v1/export/docx", json={"title": "R", "theme": "classic", "data": {}}).status_code == 401
    assert client.get("/api/v1/export/00000000-0000-0000-0000-000000000001/pdf").status_code == 401


def test_all_10_templates_pdf_and_docx_render_cleanly_a4() -> None:
    payload = _sample_resume()

    for theme_id in _PRIMARY_THEMES:
        pdf_bytes = generate_pdf_bytes(theme_id, payload, {"customAccent": "#1d4ed8"})
        assert pdf_bytes.startswith(b"%PDF-")

        reader = PdfReader(BytesIO(pdf_bytes))
        assert len(reader.pages) >= 1
        media_box = reader.pages[0].mediabox
        # ReportLab A4 = 595.27 x 841.89 points
        assert 593.0 <= float(media_box.width) <= 597.0
        assert 840.0 <= float(media_box.height) <= 844.0

        pdf_text = "\n".join(page.extract_text() or "" for page in reader.pages)
        assert "CloudCore Systems" in pdf_text
        assert "UC Berkeley" in pdf_text
        assert "Vector Search Index" in pdf_text
        assert "Sebastián Ramírez" in pdf_text or "Ramírez" in pdf_text

        docx_bytes = generate_docx_bytes(theme_id, payload, {"customAccent": "#1d4ed8"})
        assert docx_bytes.startswith(b"PK")
        doc = Document(BytesIO(docx_bytes))
        sec = doc.sections[0]
        assert abs(sec.page_width.mm - 210.0) < 1.0
        assert abs(sec.page_height.mm - 297.0) < 1.0

        docx_text = _extract_docx_all_text(docx_bytes)
        assert "CloudCore Systems" in docx_text
        assert "UC Berkeley" in docx_text
        assert "Vector Search Index" in docx_text
        assert "Sebastián Ramírez & Co" in docx_text


def test_multipage_pdf_and_docx_preserve_all_entries_across_single_and_two_col() -> None:
    dense = _dense_multipage_resume()

    for theme_id in ("classic", "classic-academic", "fresher", "software-engineer", "modern", "creative-design"):
        pdf_bytes = generate_pdf_bytes(theme_id, dense)
        reader = PdfReader(BytesIO(pdf_bytes))
        assert len(reader.pages) >= 2, f"Expected multi-page PDF for {theme_id}"

        full_pdf_text = "\n".join(page.extract_text() or "" for page in reader.pages)
        for idx in range(1, 9):
            assert f"RoleTitleMarker-{idx}" in full_pdf_text
            assert f"EnterpriseCorp-{idx}" in full_pdf_text
        assert "ProjectMarker-5" in full_pdf_text
        assert "Distributed Caching at Scale" in full_pdf_text

        docx_bytes = generate_docx_bytes(theme_id, dense)
        docx_text = _extract_docx_all_text(docx_bytes)
        for idx in range(1, 9):
            assert f"RoleTitleMarker-{idx}" in docx_text
        assert "ProjectMarker-5" in docx_text


def test_modern_two_column_pdf_keeps_sidebar_and_main_side_by_side() -> None:
    payload = _sample_resume()
    pdf_bytes = generate_pdf_bytes("modern", payload)
    reader = PdfReader(BytesIO(pdf_bytes))

    coords: list[tuple[str, float, float]] = []

    def _visitor(text, cm, tm, font_dict, font_size):
        snippet = text.strip()
        if snippet:
            coords.append((snippet, float(cm[4]), float(cm[5])))

    reader.pages[0].extract_text(visitor_text=_visitor)

    sidebar_hits = [x for t, x, _ in coords if "Sebastián Ramírez" in t or "CORE COMPETENCIES" in t]
    main_hits = [x for t, x, _ in coords if "EXECUTIVE PROFILE" in t or "PROFESSIONAL EXPERIENCE" in t]

    assert sidebar_hits and all(x < 190.0 for x in sidebar_hits), f"Expected header/skills in left sidebar, got {sidebar_hits}"
    assert main_hits and all(x > 215.0 for x in main_hits), f"Expected main sections in right column, got {main_hits}"


def test_classic_academic_supports_all_10_sections_and_omits_blank_ones() -> None:
    full_academic = {
        **_sample_resume(),
        "experience": [
            {
                "company": "MIT CSAIL",
                "role": "Research Intern",
                "period": "Summer 2024",
                "location": "Cambridge, MA",
                "desc": "• Benchmarked sparse matrix kernels.",
            }
        ],
        "education": [
            {
                "school": "UC Berkeley",
                "degree": "B.S. EECS",
                "year": "2021 - 2025",
                "location": "Berkeley, CA",
            }
        ],
        "projects": [
            {
                "name": "Academic Search",
                "tech": "Python, FAISS",
                "period": "Spring 2025",
                "location": "Honors Thesis",
                "desc": "• Indexed 20K papers.",
            }
        ],
        "skills": "Languages: Python, C++\nFrameworks: PyTorch, FastAPI",
        "achievements": [{"title": "Dean's Honors", "issuer": "Berkeley", "year": "2024", "desc": ""}],
        "publications": "• Ramirez, S. (2025). Sparse Kernel Benchmarks. Systems Workshop.",
        "relevantCoursework": "• Algorithms, Operating Systems, Distributed Systems",
        "leadership": "• President, Computer Science Society",
    }
    pdf_text = "\n".join(p.extract_text() or "" for p in PdfReader(BytesIO(generate_pdf_bytes("classic-academic", full_academic))).pages)
    for token in (
        "PROFESSIONAL SUMMARY",
        "EDUCATION",
        "EXPERIENCE",
        "PROJECTS",
        "TECHNICAL SKILLS",
        "ACHIEVEMENTS",
        "CERTIFICATIONS",
        "PUBLICATIONS",
        "RELEVANT COURSEWORK",
        "LEADERSHIP & EXTRACURRICULAR",
        "Cambridge, MA",
        "Berkeley, CA",
        "Honors Thesis",
    ):
        assert token in pdf_text, f"Missing {token} in Classic Academic PDF"

    docx_text = _extract_docx_all_text(generate_docx_bytes("classic-academic", full_academic))
    assert "Sparse Kernel Benchmarks" in docx_text
    assert "Computer Science Society" in docx_text

    sparse_academic = {
        "name": "Minimal Scholar",
        "email": "scholar@uni.edu",
        "skills": "Python, LaTeX",
    }
    sparse_pdf = "\n".join(p.extract_text() or "" for p in PdfReader(BytesIO(generate_pdf_bytes("classic-academic", sparse_academic))).pages)
    assert "Minimal Scholar" in sparse_pdf
    assert "PUBLICATIONS" not in sparse_pdf
    assert "RELEVANT COURSEWORK" not in sparse_pdf
    assert "LEADERSHIP" not in sparse_pdf


def test_hidden_sections_and_sparse_resume_supported() -> None:
    sparse = {
        "name": "Minimal Candidate",
        "skills": "Python",
        "languages": [{"language": "English", "proficiency": "Native"}],
        "hiddenSections": ["languages"],
    }
    pdf_text = "\n".join(
        p.extract_text() or "" for p in PdfReader(BytesIO(generate_pdf_bytes("classic", sparse))).pages
    )
    assert "Minimal Candidate" in pdf_text
    assert "Languages" not in pdf_text

    docx_text = _extract_docx_all_text(generate_docx_bytes("classic", sparse))
    assert "Minimal Candidate" in docx_text
    assert "LANGUAGES" not in docx_text


def test_saved_resume_export_endpoints_and_ownership(client: TestClient) -> None:
    payload = _sample_resume()

    with patch("app.api.deps.verify_firebase_id_token", return_value=_USER1_CLAIMS):
        create_res = client.post(
            "/api/v1/resumes",
            headers=_auth_header(),
            json={"title": "Sebastián's Résumé 2026!", "theme": "software-engineer", "data": payload},
        )
        assert create_res.status_code == 201
        resume_id = create_res.json()["id"]

        pdf_res = client.get(f"/api/v1/export/{resume_id}/pdf", headers=_auth_header())
        assert pdf_res.status_code == 200
        assert pdf_res.headers["content-type"] == "application/pdf"
        assert pdf_res.content.startswith(b"%PDF-")

        docx_res = client.get(f"/api/v1/export/{resume_id}/docx", headers=_auth_header())
        assert docx_res.status_code == 200
        assert "wordprocessingml.document" in docx_res.headers["content-type"]
        assert docx_res.content.startswith(b"PK")

        bad_fmt = client.get(f"/api/v1/export/{resume_id}/txt", headers=_auth_header())
        assert bad_fmt.status_code == 400

    with patch("app.api.deps.verify_firebase_id_token", return_value=_USER2_CLAIMS):
        assert client.get(f"/api/v1/export/{resume_id}/pdf", headers=_auth_header()).status_code == 404
