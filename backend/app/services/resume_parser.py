from __future__ import annotations

from io import BytesIO
import re
from typing import Any
from docx import Document
from pypdf import PdfReader

from app.services import ats_engine

MAX_UPLOAD_BYTES = 5 * 1024 * 1024  # 5 MB

_EMAIL_RE = re.compile(r"\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b")
_PHONE_RE = re.compile(r"(?:\+?\d[\d\s().\-]{7,18}\d)")
_URL_RE = re.compile(r"(?:https?://)?(?:www\.)?(?:linkedin\.com/in/[^\s|,;]+|github\.com/[^\s|,;]+|[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:/[^\s|,;]*)?)")
_YEAR_RE = re.compile(r"\b(?:19|20)\d{2}\b")

_SECTION_ALIASES: tuple[tuple[str, tuple[str, ...]], ...] = (
    ("summary", ("summary", "professional summary", "profile", "about", "objective", "career objective")),
    ("skills", ("skills", "technical skills", "core competencies", "technologies", "tech stack", "core skills")),
    ("experience", ("experience", "work experience", "employment", "professional experience", "work history", "internships")),
    ("projects", ("projects", "key projects", "personal projects", "selected projects", "academic projects")),
    ("education", ("education", "academic background", "academics", "qualifications")),
    ("certifications", ("certifications", "licenses", "certificates", "credentials")),
    ("achievements", ("achievements", "awards", "honors", "accomplishments", "publications & awards")),
    ("languages", ("languages",)),
)


class ResumeParseError(ValueError):
    """Raised when an uploaded file fails format, security, or parsing checks."""


def _detect_heading(line: str) -> str | None:
    clean = re.sub(r"[:|\-_*•\s]+$", "", line.strip()).strip().lower()
    clean = re.sub(r"^[•\-*▸\s]+", "", clean)
    if not clean or len(clean) > 48 or len(clean.split()) > 5:
        return None
    for key, aliases in _SECTION_ALIASES:
        if clean in aliases:
            return key
    return None


def _split_sections(lines: list[str]) -> tuple[list[str], dict[str, list[str]]]:
    header_lines: list[str] = []
    sections: dict[str, list[str]] = {}
    current_key: str | None = None

    for raw_line in lines:
        line = re.sub(r"\s+", " ", raw_line).strip()
        if not line:
            continue
        heading = _detect_heading(line)
        if heading:
            current_key = heading
            sections.setdefault(current_key, [])
            continue
        if current_key is None:
            header_lines.append(line)
        else:
            sections[current_key].append(line)

    return header_lines, sections


def _parse_experience_lines(lines: list[str]) -> list[dict[str, str]]:
    if not lines:
        return []
    entries: list[dict[str, str]] = []
    current: dict[str, str] | None = None
    for line in lines:
        is_bullet = bool(re.match(r"^[•\-*▸]\s*", line))
        has_period_hint = bool(re.search(r"\b(?:19|20)\d{2}\b|\bpresent\b", line, re.IGNORECASE))
        if not is_bullet and (has_period_hint or "—" in line or " | " in line or " at " in line.lower()) and len(line) < 120:
            if current and any(current.values()):
                entries.append(current)
            parts = re.split(r"\s*(?:—|\||@|\bat\b)\s*", line, maxsplit=2)
            role = parts[0].strip() if parts else line
            company = parts[1].strip() if len(parts) > 1 else ""
            period_m = re.search(r"((?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)?\s*(?:19|20)\d{2}\s*(?:[-–—to]+\s*(?:present|current|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)?\s*(?:19|20)\d{2}))?)", line, re.IGNORECASE)
            period = period_m.group(1).strip() if period_m else ""
            if period and period in company:
                company = company.replace(period, "").strip(" ,|-–—")
            if period and period in role:
                role = role.replace(period, "").strip(" ,|-–—")
            current = {"role": role, "company": company, "period": period, "desc": ""}
        else:
            if current is None:
                current = {"role": "Experience", "company": "", "period": "", "desc": line}
            else:
                current["desc"] = f"{current['desc']}\n{line}".strip() if current["desc"] else line
    if current and any(current.values()):
        entries.append(current)
    return entries[:10]


def _parse_project_lines(lines: list[str]) -> list[dict[str, str]]:
    if not lines:
        return []
    projects: list[dict[str, str]] = []
    current: dict[str, str] | None = None
    for line in lines:
        is_bullet = bool(re.match(r"^[•\-*▸]\s*", line))
        if not is_bullet and len(line) < 110:
            if current and any(current.values()):
                projects.append(current)
            parts = re.split(r"\s*(?:\||—|::|\()\s*", line, maxsplit=1)
            name = parts[0].strip(" )")
            tech = parts[1].strip(" )") if len(parts) > 1 else ""
            current = {"name": name, "tech": tech, "desc": ""}
        else:
            if current is None:
                current = {"name": line[:60], "tech": "", "desc": line}
            else:
                current["desc"] = f"{current['desc']}\n{line}".strip() if current["desc"] else line
    if current and any(current.values()):
        projects.append(current)
    return projects[:10]


def _parse_education_lines(lines: list[str]) -> list[dict[str, str]]:
    edu: list[dict[str, str]] = []
    for line in lines:
        year_m = _YEAR_RE.search(line)
        year = year_m.group(0) if year_m else ""
        cleaned = line.replace(year, "").strip(" ,|-–—()") if year else line
        parts = re.split(r"\s*(?:—|,|\||at)\s*", cleaned, maxsplit=1)
        degree = parts[0].strip() if parts else cleaned
        school = parts[1].strip() if len(parts) > 1 else ""
        if degree or school:
            edu.append({"degree": degree, "school": school or degree, "year": year})
    return edu[:6]


def _parse_achievements_lines(lines: list[str]) -> list[dict[str, str]]:
    items: list[dict[str, str]] = []
    for line in lines:
        clean = re.sub(r"^[•\-*▸]\s*", "", line).strip()
        if not clean:
            continue
        year_m = _YEAR_RE.search(clean)
        items.append(
            {
                "title": clean[:120],
                "issuer": "",
                "year": year_m.group(0) if year_m else "",
                "desc": clean if len(clean) > 120 else "",
            }
        )
    return items[:10]


def _parse_cert_lines(lines: list[str]) -> list[dict[str, str]]:
    certs: list[dict[str, str]] = []
    for line in lines:
        clean = re.sub(r"^[•\-*▸]\s*", "", line).strip()
        if not clean:
            continue
        year_m = _YEAR_RE.search(clean)
        year = year_m.group(0) if year_m else ""
        parts = re.split(r"\s*(?:—|-|\|)\s*", clean.replace(year, "").strip(" ()"), maxsplit=1)
        certs.append(
            {
                "name": parts[0].strip(),
                "issuer": parts[1].strip() if len(parts) > 1 else "",
                "year": year,
            }
        )
    return certs[:10]


def _parse_language_lines(lines: list[str]) -> list[dict[str, str]]:
    langs: list[dict[str, str]] = []
    blob = ", ".join(lines)
    for part in re.split(r"[,;•|]+", blob):
        clean = part.strip()
        if not clean:
            continue
        m = re.match(r"^([^(]+?)(?:\s*\(([^)]+)\))?$", clean)
        if m:
            langs.append({"language": m.group(1).strip(), "proficiency": (m.group(2) or "").strip()})
    return langs[:8]


def parse_resume_file(filename: str, raw_bytes: bytes) -> dict[str, Any]:
    """
    Validate and extract structured sections + ATS formatting diagnostics from a PDF or DOCX upload.
    """
    if not raw_bytes:
        raise ResumeParseError("Uploaded file is empty.")
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise ResumeParseError("File exceeds maximum allowed size of 5 MB.")

    lower_name = (filename or "").strip().lower()
    if lower_name.endswith(".pdf"):
        file_type = "pdf"
        if not raw_bytes.startswith(b"%PDF"):
            raise ResumeParseError("Invalid PDF signature; please upload a genuine .pdf resume.")
    elif lower_name.endswith(".docx"):
        file_type = "docx"
        if not raw_bytes.startswith(b"PK\x03\x04"):
            raise ResumeParseError("Invalid DOCX archive signature; please upload a genuine .docx resume.")
    else:
        raise ResumeParseError("Unsupported file format. Please upload a .pdf or .docx resume.")

    formatting_issues: list[str] = []
    raw_lines: list[str] = []
    page_count = 1
    table_count = 0

    if file_type == "pdf":
        try:
            reader = PdfReader(BytesIO(raw_bytes))
            page_count = max(1, len(reader.pages))
            for page in reader.pages:
                text = page.extract_text() or ""
                raw_lines.extend(text.splitlines())
        except Exception as exc:
            raise ResumeParseError(f"Could not read PDF document ({exc.__class__.__name__}).") from exc
    else:
        try:
            doc = Document(BytesIO(raw_bytes))
            for p in doc.paragraphs:
                if p.text.strip():
                    raw_lines.append(p.text.strip())
            table_count = len(doc.tables)
            for tbl in doc.tables:
                for row in tbl.rows:
                    row_cells = [c.text.strip() for c in row.cells if c.text.strip()]
                    for cell_txt in row_cells:
                        raw_lines.extend(line.strip() for line in cell_txt.splitlines() if line.strip())
            page_count = max(1, round(len(" ".join(raw_lines).split()) / 420))
        except Exception as exc:
            raise ResumeParseError(f"Could not read DOCX document ({exc.__class__.__name__}).") from exc

    full_text = "\n".join(raw_lines).strip()
    word_count = len(full_text.split())

    if file_type == "pdf" and len(full_text) < 80:
        formatting_issues.append(
            "Very little selectable text detected; the PDF may be scanned/image-based and unreadable by standard ATS parsers."
        )
    if table_count > 1:
        formatting_issues.append(
            f"Detected {table_count} layout table(s) in DOCX; complex multi-cell tables can confuse older ATS parsers."
        )
    if page_count > 3:
        formatting_issues.append(
            f"Document spans {page_count} pages; most ATS-friendly resumes stay within 1–2 pages."
        )

    non_ascii_ratio = sum(1 for ch in full_text if ord(ch) > 127) / max(1, len(full_text))
    if non_ascii_ratio > 0.08:
        formatting_issues.append(
            "High ratio of special or non-standard symbols detected; use standard bullet points and UTF-8 fonts."
        )

    header_lines, sections = _split_sections(raw_lines)
    detected_sections = list(sections.keys())
    if not detected_sections:
        formatting_issues.append(
            "Standard section headings (Summary, Skills, Experience, Education) were not clearly recognized."
        )

    header_blob = " ".join(header_lines[:8]) if header_lines else full_text[:400]
    email_m = _EMAIL_RE.search(full_text)
    phone_m = _PHONE_RE.search(header_blob) or _PHONE_RE.search(full_text[:600])

    name_guess = ""
    for line in header_lines[:4]:
        if "@" in line or "http" in line.lower() or len(_PHONE_RE.findall(line)) > 0:
            continue
        if 2 <= len(line.split()) <= 5 and len(line) <= 50:
            name_guess = line
            break

    links: dict[str, str] = {"linkedin": "", "github": "", "portfolio": "", "website": ""}
    for raw_url in _URL_RE.findall(full_text[:1500]):
        norm = raw_url if raw_url.startswith("http") else f"https://{raw_url}"
        low = norm.lower()
        if "linkedin.com" in low and not links["linkedin"]:
            links["linkedin"] = norm
        elif "github.com" in low and not links["github"]:
            links["github"] = norm
        elif email_m and email_m.group(0).split("@")[1].lower() in low:
            continue
        elif not links["portfolio"]:
            links["portfolio"] = norm

    raw_skills_lines = sections.get("skills", [])
    canonical_skills = ats_engine._extract_canonical_skills(full_text)
    parsed_skill_tokens: list[str] = []
    seen_sk: set[str] = set()
    for sk_line in raw_skills_lines:
        for tok in re.split(r"[,;•|/]+", sk_line):
            clean = tok.strip()
            if clean and len(clean) <= 45 and clean.lower() not in seen_sk:
                seen_sk.add(clean.lower())
                parsed_skill_tokens.append(clean)
    for c_sk in canonical_skills:
        if c_sk.lower() not in seen_sk:
            seen_sk.add(c_sk.lower())
            parsed_skill_tokens.append(c_sk)

    experience = _parse_experience_lines(sections.get("experience", []))
    projects = _parse_project_lines(sections.get("projects", []))
    education = _parse_education_lines(sections.get("education", []))
    certifications = _parse_cert_lines(sections.get("certifications", []))
    achievements = _parse_achievements_lines(sections.get("achievements", []))
    languages = _parse_language_lines(sections.get("languages", []))
    summary = " ".join(sections.get("summary", [])).strip()

    if not email_m:
        formatting_issues.append("No parseable email address detected in contact header.")
    if not experience and not projects:
        formatting_issues.append("No clearly labeled Experience or Projects section detected.")

    # Compute ATS Parsing Compatibility score independently from job matching
    compat = 100
    if len(full_text) < 80:
        compat -= 55
    if not detected_sections:
        compat -= 20
    elif len(detected_sections) < 3:
        compat -= 10
    if not email_m:
        compat -= 10
    if table_count > 1:
        compat -= 10
    if page_count > 3:
        compat -= 8
    if non_ascii_ratio > 0.08:
        compat -= 8
    parsing_compatibility_score = max(0, min(100, compat))

    parsed_resume = {
        "name": name_guess,
        "email": email_m.group(0) if email_m else "",
        "phone": phone_m.group(0).strip() if phone_m else "",
        "location": "",
        "linkedin": links["linkedin"],
        "github": links["github"],
        "portfolio": links["portfolio"],
        "website": links["website"],
        "summary": summary,
        "skills": ", ".join(parsed_skill_tokens[:30]),
        "experience": experience,
        "projects": projects,
        "education": education,
        "certifications": certifications,
        "achievements": achievements,
        "languages": languages,
    }

    return {
        "filename": filename,
        "file_type": file_type,
        "page_count": page_count,
        "word_count": word_count,
        "parsing_compatibility_score": parsing_compatibility_score,
        "detected_sections": detected_sections,
        "formatting_issues": formatting_issues,
        "parsed_resume": parsed_resume,
        "raw_text_preview": full_text[:1500],
    }
