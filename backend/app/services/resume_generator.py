from __future__ import annotations

import json
import re
from typing import Any
from pydantic import BaseModel, Field

from app.core.config import Settings, get_settings
from app.schemas.ai import EnhanceBulletRequest, GenerateSummaryRequest
from app.schemas.generation import ResumeGenerateRequest, ResumeGenerateResponse
from app.schemas.portfolio import ExtractedSourceStatus, PortfolioExtractRequest
from app.services import ats_engine, gemini_service, portfolio_extractor


class _GeneratedExperience(BaseModel):
    company: str = ""
    role: str = ""
    period: str = ""
    desc: str = ""


class _GeneratedProject(BaseModel):
    name: str = ""
    tech: str = ""
    desc: str = ""


class _GeneratedEducation(BaseModel):
    school: str = ""
    degree: str = ""
    year: str = ""


class _GeminiGeneratedResumePayload(BaseModel):
    summary: str
    skills: str
    experience: list[_GeneratedExperience] = Field(default_factory=list)
    projects: list[_GeneratedProject] = Field(default_factory=list)
    education: list[_GeneratedEducation] = Field(default_factory=list)
    tailoring_highlights: list[str] = Field(default_factory=list)


def recommend_theme_for_role(target_role: str, tone: str) -> str:
    """Pick the most suitable ATS template from our 10 primary themes."""
    if tone == "fresher":
        return "fresher"
    if tone == "academic":
        return "academic-research"

    lower = target_role.lower()
    mapping: list[tuple[tuple[str, ...], str]] = [
        (("data scientist", "machine learning", "ml engineer", "ai engineer", "analytics", "data analyst"), "data-scientist"),
        (("software", "developer", "backend", "frontend", "full stack", "fullstack", "devops", "sre", "cloud"), "software-engineer"),
        (("marketing", "sales", "growth", "seo", "brand", "account executive"), "marketing-sales"),
        (("finance", "accountant", "fp&a", "auditor", "controller", "financial", "investment"), "finance-accounting"),
        (("designer", "ux", "ui/ux", "creative", "graphic", "product design"), "creative-design"),
        (("director", "vp", "executive", "head of", "chief", "manager", "product manager"), "management-executive"),
        (("research", "professor", "phd", "postdoc", "scientist", "fellow", "lecturer"), "academic-research"),
        (("intern", "student", "fresher", "graduate", "entry level", "junior"), "fresher"),
    ]
    for triggers, theme_id in mapping:
        if any(t in lower for t in triggers):
            return theme_id
    return "management-executive" if tone == "executive" else "modern"


def _merge_candidate_sources(req: ResumeGenerateRequest) -> tuple[dict[str, Any], list[ExtractedSourceStatus], list[str]]:
    """
    Combine explicit resume_data with optional live portfolio extraction from Stage 3
    without overwriting user-entered contact details or erasing existing items.
    """
    base = dict(req.resume_data or {})
    warnings: list[str] = []
    sources: list[ExtractedSourceStatus] = []

    github = (req.github if req.github is not None else base.get("github")) or ""
    linkedin = (req.linkedin if req.linkedin is not None else base.get("linkedin")) or ""
    portfolio = (req.portfolio if req.portfolio is not None else base.get("portfolio")) or ""
    website = (req.website if req.website is not None else base.get("website")) or ""
    pasted = req.pasted_text or ""

    has_portfolio_input = any(str(v).strip() for v in (github, linkedin, portfolio, website, pasted))
    extracted_payload = None

    if req.include_portfolio_extraction and has_portfolio_input:
        ext_resp = portfolio_extractor.extract_portfolio(
            PortfolioExtractRequest(
                github=str(github).strip() or None,
                linkedin=str(linkedin).strip() or None,
                portfolio=str(portfolio).strip() or None,
                website=str(website).strip() or None,
                pasted_text=pasted.strip() or None,
                use_ai_refinement=True,
            )
        )
        sources = ext_resp.sources
        warnings.extend(ext_resp.warnings)
        extracted_payload = ext_resp.extracted

    existing_skills = [
        s.strip()
        for s in re.split(r"[,;\n]+", str(base.get("skills") or ""))
        if s.strip()
    ]
    merged_skills = portfolio_extractor._merge_skills(
        existing_skills,
        extracted_payload.skills if extracted_payload else [],
    )

    existing_exp = [e for e in (base.get("experience") or []) if isinstance(e, dict) and any(str(e.get(k) or "").strip() for k in ("role", "company", "desc"))]
    if extracted_payload and extracted_payload.experience:
        seen_exp = {(str(e.get("company") or "").lower(), str(e.get("role") or "").lower()) for e in existing_exp}
        for item in extracted_payload.experience:
            key = (item.company.lower(), item.role.lower())
            if key not in seen_exp and (item.role or item.desc):
                seen_exp.add(key)
                existing_exp.append(item.model_dump())

    existing_proj = [p for p in (base.get("projects") or []) if isinstance(p, dict) and any(str(p.get(k) or "").strip() for k in ("name", "desc"))]
    if extracted_payload and extracted_payload.projects:
        seen_proj = {str(p.get("name") or "").strip().lower() for p in existing_proj}
        for item in extracted_payload.projects:
            if item.name.strip().lower() not in seen_proj and item.name.strip():
                seen_proj.add(item.name.strip().lower())
                existing_proj.append(item.model_dump())

    existing_edu = [e for e in (base.get("education") or []) if isinstance(e, dict) and any(str(e.get(k) or "").strip() for k in ("school", "degree"))]
    if extracted_payload and extracted_payload.education:
        seen_edu = {(str(e.get("school") or "").strip().lower(), str(e.get("degree") or "").strip().lower()) for e in existing_edu}
        for item in extracted_payload.education:
            key = (item.school.strip().lower(), item.degree.strip().lower())
            if (item.school.strip() or item.degree.strip()) and key not in seen_edu:
                seen_edu.add(key)
                existing_edu.append(item.model_dump())

    merged: dict[str, Any] = {
        "name": str(base.get("name") or "").strip() or (extracted_payload.name if extracted_payload else "") or "",
        "email": str(base.get("email") or "").strip() or (extracted_payload.email if extracted_payload else "") or "",
        "phone": str(base.get("phone") or "").strip(),
        "location": str(base.get("location") or "").strip() or (extracted_payload.location if extracted_payload else "") or "",
        "linkedin": str(linkedin).strip() or (extracted_payload.discovered_links.get("linkedin", "") if extracted_payload else ""),
        "github": str(github).strip() or (extracted_payload.discovered_links.get("github", "") if extracted_payload else ""),
        "portfolio": str(portfolio).strip(),
        "website": str(website).strip() or (extracted_payload.discovered_links.get("website", "") if extracted_payload else ""),
        "summary": str(base.get("summary") or "").strip() or (extracted_payload.summary if extracted_payload else "") or "",
        "skills": ", ".join(merged_skills),
        "experience": existing_exp,
        "projects": existing_proj,
        "education": existing_edu,
        "certifications": base.get("certifications") or [],
        "languages": base.get("languages") or [],
        "customSections": base.get("customSections") or [],
        "targetJobTitle": req.target_role.strip(),
        "targetJobDescription": ats_engine.clean_html_text(req.job_description or base.get("targetJobDescription") or ""),
    }
    return merged, sources, warnings


def _fallback_synthesize(
    merged: dict[str, Any],
    target_role: str,
    jd_keywords: list[str],
    reason: str,
) -> tuple[dict[str, Any], list[str]]:
    """Deterministic NLP fallback that reorders JD-matching skills and formats bullets."""
    raw_skills = [s.strip() for s in str(merged.get("skills") or "").split(",") if s.strip()]
    jd_lower = {kw.lower() for kw in jd_keywords}
    # Put skills relevant to the target JD/role first cleanly
    prioritized = [s for s in raw_skills if s.lower() in jd_lower]
    remaining = [s for s in raw_skills if s.lower() not in jd_lower]
    ordered_skills = prioritized + remaining

    highlights = [
        f"{exp.get('role', '')} at {exp.get('company', '')}".strip()
        for exp in (merged.get("experience") or [])[:2]
        if exp.get("role") or exp.get("company")
    ]
    summary_text = str(merged.get("summary") or "").strip()
    if len(summary_text) < 40:
        summary_res = gemini_service._fallback_generate_summary(
            GenerateSummaryRequest(
                target_role=target_role,
                skills=", ".join(ordered_skills),
                experience_highlights=highlights,
                years_experience=max(1, len(merged.get("experience") or []) * 2),
                job_description=merged.get("targetJobDescription") or None,
            ),
            reason,
        )
        summary_text = summary_res.options[0]

    formatted_exp = []
    for exp in merged.get("experience") or []:
        desc = str(exp.get("desc") or "").strip()
        enhanced_desc = (
            gemini_service._fallback_enhance_bullet(
                EnhanceBulletRequest(text=desc, role=str(exp.get("role") or ""), target_role=target_role),
                reason,
            ).enhanced_text
            if desc
            else ""
        )
        formatted_exp.append({**exp, "desc": enhanced_desc})

    formatted_proj = []
    for proj in merged.get("projects") or []:
        desc = str(proj.get("desc") or "").strip()
        enhanced_desc = (
            gemini_service._fallback_enhance_bullet(
                EnhanceBulletRequest(text=desc, role=str(proj.get("name") or ""), context_type="project"),
                reason,
            ).enhanced_text
            if desc
            else ""
        )
        formatted_proj.append({**proj, "desc": enhanced_desc})

    synthesized = {
        **merged,
        "summary": summary_text,
        "skills": ", ".join(ordered_skills),
        "experience": formatted_exp,
        "projects": formatted_proj,
    }
    highlights_notes = [
        f"Prioritized {len(prioritized)} JD/role-aligned skill(s) at the top of your Skills section."
        if prioritized
        else "Normalized Skills formatting without adding unverified claims.",
        "Applied ATS action-verb formatting to experience and project descriptions.",
    ]
    return synthesized, highlights_notes


def generate_tailored_resume(
    req: ResumeGenerateRequest,
    settings: Settings | None = None,
) -> ResumeGenerateResponse:
    """
    End-to-end resume generation combining Stage 3 portfolio extraction, candidate input,
    Stage 2 NLP/TF-IDF target keyword extraction, and Stage 1 Gemini AI synthesis.
    """
    cfg = settings or get_settings()
    merged, sources, warnings = _merge_candidate_sources(req)

    stopwords, _ = ats_engine._load_nltk_tools()
    jd_clean = str(merged.get("targetJobDescription") or "")
    target_keywords, _ = ats_engine._extract_target_keywords(jd_clean, req.target_role, stopwords)

    recommended_theme = recommend_theme_for_role(req.target_role, req.tone)
    source_used: str = "fallback"
    model_used: str | None = None
    tailoring_highlights: list[str] = []
    final_resume = dict(merged)

    candidate_facts = {
        "summary": merged["summary"],
        "skills": merged["skills"],
        "experience": merged["experience"],
        "projects": merged["projects"],
        "education": merged["education"],
    }

    system_prompt = (
        "You are an expert ATS resume writer synthesizing factual candidate data into a job-specific resume. "
        f"Requested tone: {req.tone}. "
        "CRITICAL INTEGRITY RULE: Preserve factual companies, job titles, dates, schools, degrees, and project names. "
        "NEVER fabricate employers, degrees, certifications, or fake percentage metrics. "
        "Prioritize relevant skills present in Candidate Facts + Extracted Portfolio and craft strong ATS-friendly bullets."
    )
    user_prompt = (
        f"Target Role: {req.target_role}\n"
        f"NLP-Extracted High-Priority Role/JD Keywords: {', '.join(target_keywords[:16])}\n"
        f"Target Job Description:\n{jd_clean[:5000] or 'None provided — optimize cleanly for Target Role'}\n\n"
        f"Verified Candidate Facts & Portfolio Data JSON:\n{json.dumps(candidate_facts, ensure_ascii=False)[:10000]}\n\n"
        "Return JSON with refined 'summary', prioritized comma-separated 'skills' (only skills justified by candidate facts), "
        "'experience' items, 'projects' items, 'education' items, and 2-4 'tailoring_highlights'."
    )

    try:
        parsed, model_name = gemini_service._generate_structured_json(
            _GeminiGeneratedResumePayload,
            system_prompt,
            user_prompt,
            cfg,
        )
        source_used = "gemini"
        model_used = model_name
        final_resume["summary"] = parsed.summary.strip() or final_resume["summary"]
        gemini_skills = [
            s.strip()
            for s in re.split(r"[,;\n]+", parsed.skills or "")
            if s.strip()
        ]
        user_skills = [
            s.strip()
            for s in re.split(r"[,;\n]+", str(merged.get("skills") or ""))
            if s.strip()
        ]
        preserved_skills = portfolio_extractor._merge_skills(gemini_skills, user_skills)
        final_resume["skills"] = ", ".join(preserved_skills) or final_resume["skills"]
        if merged["experience"] and parsed.experience:
            final_resume["experience"] = [item.model_dump() for item in parsed.experience]
        if merged["projects"] and parsed.projects:
            final_resume["projects"] = [item.model_dump() for item in parsed.projects]
        if merged["education"] and parsed.education:
            final_resume["education"] = [item.model_dump() for item in parsed.education]
        tailoring_highlights = parsed.tailoring_highlights[:5]
    except gemini_service._GeminiUnavailableError as exc:
        warnings.append(str(exc))
        final_resume, tailoring_highlights = _fallback_synthesize(
            merged, req.target_role, target_keywords, str(exc)
        )

    if not final_resume.get("experience") and not final_resume.get("projects"):
        warnings.append(
            "No prior work experience or projects were supplied or extracted; add roles, internships, or GitHub links for a complete resume."
        )

    ats_eval = None
    if req.run_ats_check:
        ats_eval = ats_engine.evaluate_resume_ats(
            resume_data=final_resume,
            target_role=req.target_role,
            job_description=jd_clean or None,
        )
        final_resume["atsScore"] = ats_eval.overall_score

    return ResumeGenerateResponse(
        generated_resume=final_resume,
        recommended_theme=recommended_theme,
        tailoring_highlights=tailoring_highlights,
        extraction_sources=sources,
        ats_evaluation=ats_eval,
        source=source_used,  # type: ignore[arg-type]
        model_used=model_used,
        warnings=warnings,
    )
