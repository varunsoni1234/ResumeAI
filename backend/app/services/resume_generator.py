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


class _GeneratedAchievement(BaseModel):
    title: str = ""
    issuer: str = ""
    year: str = ""
    desc: str = ""


class _GeminiGeneratedResumePayload(BaseModel):
    headline: str = ""
    summary: str
    skills: str
    experience: list[_GeneratedExperience] = Field(default_factory=list)
    projects: list[_GeneratedProject] = Field(default_factory=list)
    education: list[_GeneratedEducation] = Field(default_factory=list)
    achievements: list[_GeneratedAchievement] = Field(default_factory=list)
    tailoring_highlights: list[str] = Field(default_factory=list)


_SAMPLE_NAMES = {"john doe", "dr. alex rivera", "emily zhang", "marcus vance"}
_SAMPLE_EMAILS = {
    "john.doe@example.com",
    "alex.rivera@ai-research.org",
    "emily.zhang@alumni.edu",
    "marcus.vance@executive.io",
}
_SAMPLE_URL_MARKERS = ("johndoe", "alex-rivera-ds", "alexrivera", "emilyzhang", "marcus-vance-pm", "marcusvance")


def _scrub_sample_resume_data(raw_data: dict[str, Any]) -> tuple[dict[str, Any], bool]:
    """Strip pre-populated demo/John Doe sample fields so they never leak into real candidates."""
    base = dict(raw_data or {})
    name_low = str(base.get("name") or "").strip().lower()
    email_low = str(base.get("email") or "").strip().lower()
    links_blob = " ".join(str(base.get(k) or "").lower() for k in ("linkedin", "github", "portfolio", "website"))

    is_sample = (
        name_low in _SAMPLE_NAMES
        or email_low in _SAMPLE_EMAILS
        or any(marker in links_blob for marker in _SAMPLE_URL_MARKERS)
    )
    if not is_sample:
        return base, False

    cleaned = {
        "linkedin": "" if any(m in str(base.get("linkedin") or "").lower() for m in _SAMPLE_URL_MARKERS) else base.get("linkedin", ""),
        "github": "" if any(m in str(base.get("github") or "").lower() for m in _SAMPLE_URL_MARKERS) else base.get("github", ""),
        "portfolio": "" if any(m in str(base.get("portfolio") or "").lower() for m in _SAMPLE_URL_MARKERS) else base.get("portfolio", ""),
        "website": "" if any(m in str(base.get("website") or "").lower() for m in _SAMPLE_URL_MARKERS) else base.get("website", ""),
        "name": "" if name_low in _SAMPLE_NAMES else base.get("name", ""),
        "email": "" if email_low in _SAMPLE_EMAILS else base.get("email", ""),
        "phone": "",
        "location": "",
        "summary": "",
        "skills": "",
        "education": [],
        "experience": [],
        "projects": [],
        "certifications": [],
        "achievements": [],
        "languages": [],
        "customSections": [],
        "targetJobTitle": base.get("targetJobTitle") or "",
        "targetJobDescription": base.get("targetJobDescription") or "",
    }
    return cleaned, True


def recommend_theme_for_role(target_role: str, tone: str, resume_type: str = "job_specific") -> str:
    """Pick the most suitable ATS template from our 11 primary themes."""
    if resume_type in {"fresher", "internship"} or tone == "fresher":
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


def _merge_candidate_sources(
    req: ResumeGenerateRequest,
) -> tuple[dict[str, Any], list[ExtractedSourceStatus], list[str], dict[str, str]]:
    """
    Combine validated candidate resume_data with optional live portfolio extraction
    without overwriting user-entered contact details or retaining sample placeholders.
    """
    base, was_scrubbed = _scrub_sample_resume_data(dict(req.resume_data or {}))
    warnings: list[str] = []
    if was_scrubbed:
        warnings.append("Removed unedited sample/demo placeholder fields before synthesis.")
    sources: list[ExtractedSourceStatus] = []
    provenance: dict[str, str] = {}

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

    user_name = str(base.get("name") or "").strip()
    ext_name = (extracted_payload.name or "").strip() if extracted_payload else ""
    final_name = user_name or ext_name or (extracted_payload.username or "" if extracted_payload else "")
    provenance["name"] = "user" if user_name else ("extracted" if final_name else "missing")

    user_email = str(base.get("email") or "").strip()
    ext_email = (extracted_payload.email or "").strip() if extracted_payload else ""
    final_email = user_email or ext_email
    provenance["email"] = "user" if user_email else ("extracted" if final_email else "missing")

    user_phone = str(base.get("phone") or "").strip()
    provenance["phone"] = "user" if user_phone else "missing"

    user_loc = str(base.get("location") or "").strip()
    ext_loc = (extracted_payload.location or "").strip() if extracted_payload else ""
    final_loc = user_loc or ext_loc
    provenance["location"] = "user" if user_loc else ("extracted" if final_loc else "missing")

    existing_skills = [
        s.strip()
        for s in re.split(r"[,;\n]+", str(base.get("skills") or ""))
        if s.strip()
    ]
    ext_skills = extracted_payload.skills if extracted_payload else []
    merged_skills = portfolio_extractor._merge_skills(existing_skills, ext_skills)
    if existing_skills and ext_skills:
        provenance["skills"] = "merged (user + extracted)"
    elif ext_skills:
        provenance["skills"] = "extracted"
    elif existing_skills:
        provenance["skills"] = "user"
    else:
        provenance["skills"] = "missing"

    existing_exp = [
        e
        for e in (base.get("experience") or [])
        if isinstance(e, dict) and any(str(e.get(k) or "").strip() for k in ("role", "company", "desc"))
    ]
    exp_added_from_ext = False
    if extracted_payload and extracted_payload.experience:
        seen_exp = {(str(e.get("company") or "").lower(), str(e.get("role") or "").lower()) for e in existing_exp}
        for item in extracted_payload.experience:
            key = (item.company.lower(), item.role.lower())
            if key not in seen_exp and (item.role or item.desc):
                seen_exp.add(key)
                existing_exp.append(item.model_dump())
                exp_added_from_ext = True
    provenance["experience"] = (
        "merged (user + extracted)" if (exp_added_from_ext and existing_exp) else ("extracted" if exp_added_from_ext else ("user" if existing_exp else "missing"))
    )

    existing_proj = [
        {k: p.get(k, "") for k in ("name", "tech", "desc") if k in p} | {"name": str(p.get("name") or ""), "tech": str(p.get("tech") or ""), "desc": str(p.get("desc") or "")}
        for p in (base.get("projects") or [])
        if isinstance(p, dict) and any(str(p.get(k) or "").strip() for k in ("name", "desc"))
    ]
    proj_added_from_ext = False
    if extracted_payload and extracted_payload.projects:
        seen_proj = {str(p.get("name") or "").strip().lower() for p in existing_proj}
        for item in extracted_payload.projects:
            if item.name.strip().lower() not in seen_proj and item.name.strip():
                seen_proj.add(item.name.strip().lower())
                existing_proj.append({"name": item.name, "tech": item.tech, "desc": item.desc})
                proj_added_from_ext = True
    provenance["projects"] = (
        "merged (user + extracted)" if (proj_added_from_ext and existing_proj) else ("extracted" if proj_added_from_ext else ("user" if existing_proj else "missing"))
    )

    existing_edu = [
        e
        for e in (base.get("education") or [])
        if isinstance(e, dict) and any(str(e.get(k) or "").strip() for k in ("school", "degree"))
    ]
    edu_added_from_ext = False
    if extracted_payload and extracted_payload.education:
        seen_edu = {(str(e.get("school") or "").strip().lower(), str(e.get("degree") or "").strip().lower()) for e in existing_edu}
        for item in extracted_payload.education:
            key = (item.school.strip().lower(), item.degree.strip().lower())
            if (item.school.strip() or item.degree.strip()) and key not in seen_edu:
                seen_edu.add(key)
                existing_edu.append(item.model_dump())
                edu_added_from_ext = True
    provenance["education"] = "extracted" if edu_added_from_ext else ("user" if existing_edu else "missing")

    user_summary = str(base.get("summary") or "").strip()
    ext_summary = (extracted_payload.summary or "").strip() if extracted_payload else ""
    user_headline = str(base.get("headline") or req.target_role or "").strip()

    merged: dict[str, Any] = {
        "name": final_name,
        "headline": user_headline,
        "email": final_email,
        "phone": user_phone,
        "location": final_loc,
        "linkedin": str(linkedin).strip() or (extracted_payload.discovered_links.get("linkedin", "") if extracted_payload else ""),
        "github": str(github).strip() or (extracted_payload.discovered_links.get("github", "") if extracted_payload else ""),
        "portfolio": str(portfolio).strip(),
        "website": str(website).strip() or (extracted_payload.discovered_links.get("website", "") if extracted_payload else ""),
        "summary": user_summary or ext_summary,
        "skills": ", ".join(merged_skills),
        "experience": existing_exp,
        "projects": existing_proj,
        "education": existing_edu,
        "certifications": [c for c in (base.get("certifications") or []) if isinstance(c, dict) and any(str(v).strip() for v in c.values())],
        "achievements": [a for a in (base.get("achievements") or []) if isinstance(a, dict) and any(str(v).strip() for v in a.values())],
        "languages": [l for l in (base.get("languages") or []) if isinstance(l, dict) and any(str(v).strip() for v in l.values())],
        "publications": str(base.get("publications") or "").strip(),
        "relevantCoursework": str(base.get("relevantCoursework") or "").strip(),
        "leadership": str(base.get("leadership") or "").strip(),
        "customSections": base.get("customSections") or [],
        "targetJobTitle": req.target_role.strip(),
        "targetJobDescription": ats_engine.clean_html_text(req.job_description or base.get("targetJobDescription") or ""),
    }
    return merged, sources, warnings, provenance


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


def _compute_missing_info_prompts(resume: dict[str, Any]) -> list[str]:
    prompts: list[str] = []
    if not str(resume.get("name") or "").strip():
        prompts.append("Add your full name in Personal Details.")
    if not str(resume.get("email") or "").strip():
        prompts.append("Add your contact email address so recruiters can reach you.")
    if not str(resume.get("phone") or "").strip():
        prompts.append("Add your phone number (never auto-invented from public links).")
    if not str(resume.get("location") or "").strip():
        prompts.append("Add your city/location for role matching.")
    if not resume.get("education"):
        prompts.append("Add your Education degree, school, and graduation year.")
    if not resume.get("experience"):
        prompts.append("Add internships, volunteer work, or full-time experience if applicable.")
    return prompts


def generate_tailored_resume(
    req: ResumeGenerateRequest,
    settings: Settings | None = None,
) -> ResumeGenerateResponse:
    """
    End-to-end resume generation combining live portfolio extraction, validated candidate input,
    NLP keyword/topic extraction, Gemini synthesis with strict fact preservation, and Python ATS scoring.
    """
    cfg = settings or get_settings()
    merged, sources, warnings, provenance = _merge_candidate_sources(req)

    stopwords, _ = ats_engine._load_nltk_tools()
    jd_clean = str(merged.get("targetJobDescription") or "")
    target_keywords, _ = ats_engine._extract_target_keywords(jd_clean, req.target_role, stopwords)

    recommended_theme = recommend_theme_for_role(req.target_role, req.tone, req.resume_type)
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
        "certifications": merged["certifications"],
        "achievements": merged["achievements"],
    }

    system_prompt = (
        "You are an expert ATS resume writer synthesizing factual candidate data into a job-specific resume. "
        f"Resume mode: {req.resume_type}. Requested tone: {req.tone}. "
        "CRITICAL INTEGRITY RULE: Preserve exact companies, job titles, dates, schools, degrees, certification issuers, "
        "and project names. NEVER fabricate employers, degrees, phone numbers, emails, certifications, achievements, "
        "unpossessed skills, or fake numerical metrics. Only refine phrasing and craft a professional headline and summary "
        "strictly grounded in Candidate Facts JSON."
    )
    user_prompt = (
        f"Target Role: {req.target_role}\n"
        f"Resume Type: {req.resume_type}\n"
        f"NLP-Extracted High-Priority Role/JD Keywords: {', '.join(target_keywords[:16])}\n"
        f"Target Job Description:\n{jd_clean[:5000] or 'None provided — optimize cleanly for Target Role'}\n\n"
        f"Verified Candidate Facts & Portfolio Data JSON:\n{json.dumps(candidate_facts, ensure_ascii=False)[:10000]}\n\n"
        "Return JSON with concise 'headline', refined 'summary', prioritized comma-separated 'skills' (ONLY skills justified by candidate facts), "
        "'experience' items, 'projects' items, 'education' items, 'achievements' items, and 2-4 'tailoring_highlights'."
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

        headline_text = parsed.headline.strip() or final_resume.get("headline") or req.target_role.strip()
        final_resume["headline"] = headline_text
        final_resume["targetJobTitle"] = final_resume.get("targetJobTitle") or headline_text
        provenance["headline"] = "ai_generated"

        if parsed.summary.strip():
            final_resume["summary"] = parsed.summary.strip()
            provenance["summary"] = "ai_generated"
        else:
            provenance["summary"] = "user" if merged.get("summary") else "missing"

        # Enforce strict verified-skill preservation: only keep skills justified by candidate facts!
        user_skills = [
            s.strip()
            for s in re.split(r"[,;\n]+", str(merged.get("skills") or ""))
            if s.strip()
        ]
        user_skill_set = {s.lower() for s in user_skills}
        facts_blob = json.dumps(candidate_facts, ensure_ascii=False).lower()
        gemini_skills = [
            s.strip()
            for s in re.split(r"[,;\n]+", parsed.skills or "")
            if s.strip() and (s.strip().lower() in user_skill_set or s.strip().lower() in facts_blob)
        ]
        preserved_skills = portfolio_extractor._merge_skills(gemini_skills, user_skills)
        final_resume["skills"] = ", ".join(preserved_skills) or final_resume["skills"]

        # Fact-preservation guard on Experience, Projects, Education, Achievements
        if merged["experience"]:
            if parsed.experience and len(parsed.experience) == len(merged["experience"]):
                reconciled_exp = []
                for orig, ai_item in zip(merged["experience"], parsed.experience):
                    reconciled_exp.append(
                        {
                            "company": orig.get("company") or ai_item.company,
                            "role": orig.get("role") or ai_item.role,
                            "period": orig.get("period") or ai_item.period,
                            "desc": ai_item.desc.strip() or orig.get("desc") or "",
                        }
                    )
                final_resume["experience"] = reconciled_exp
                provenance["experience"] = "ai_refined"
            elif parsed.experience:
                # Filter only companies present in original merged experience
                known_cos = {str(e.get("company") or "").strip().lower() for e in merged["experience"] if e.get("company")}
                filtered_exp = [
                    item.model_dump()
                    for item in parsed.experience
                    if not known_cos or item.company.strip().lower() in known_cos
                ]
                if filtered_exp:
                    final_resume["experience"] = filtered_exp
                    provenance["experience"] = "ai_refined"
        else:
            final_resume["experience"] = []

        if merged["projects"]:
            if parsed.projects:
                known_p = {str(p.get("name") or "").strip().lower() for p in merged["projects"] if p.get("name")}
                filtered_proj = [
                    item.model_dump()
                    for item in parsed.projects
                    if not known_p or item.name.strip().lower() in known_p
                ]
                if filtered_proj:
                    final_resume["projects"] = filtered_proj
                    provenance["projects"] = "ai_refined"
        else:
            final_resume["projects"] = []

        # Preserve factual education/achievements strictly if candidate provided none
        if not merged["education"]:
            final_resume["education"] = []
        if not merged["achievements"]:
            final_resume["achievements"] = []

        tailoring_highlights = parsed.tailoring_highlights[:5]
    except gemini_service._GeminiUnavailableError as exc:
        warnings.append(str(exc))
        final_resume, tailoring_highlights = _fallback_synthesize(
            merged, req.target_role, target_keywords, str(exc)
        )
        final_resume["headline"] = final_resume.get("headline") or req.target_role.strip()
        provenance["headline"] = "fallback"
        provenance["summary"] = "fallback"

    if not final_resume.get("experience") and not final_resume.get("projects"):
        warnings.append(
            "No prior work experience or projects were supplied or extracted; add roles, internships, or GitHub links for a complete resume."
        )

    missing_prompts = _compute_missing_info_prompts(final_resume)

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
        headline=str(final_resume.get("headline") or ""),
        recommended_theme=recommended_theme,
        tailoring_highlights=tailoring_highlights,
        extraction_sources=sources,
        ats_evaluation=ats_eval,
        field_provenance=provenance,
        missing_info_prompts=missing_prompts,
        source=source_used,  # type: ignore[arg-type]
        model_used=model_used,
        warnings=warnings,
    )
