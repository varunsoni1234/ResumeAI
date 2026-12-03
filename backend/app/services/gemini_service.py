from __future__ import annotations

import json
import logging
import os
import re
import time
from typing import Any, TypeVar
from google import genai
from google.genai import errors as genai_errors
from google.genai import types as genai_types
from pydantic import BaseModel, Field, ValidationError

from app.core.config import Settings, get_settings
from app.schemas.ai import (
    AiStatusResponse,
    AnalyzeJdRequest,
    AnalyzeJdResponse,
    EnhanceBulletRequest,
    EnhanceBulletResponse,
    ExperienceRewrite,
    GenerateSummaryRequest,
    GenerateSummaryResponse,
    ImprovementSuggestion,
    ImproveResumeRequest,
    ImproveResumeResponse,
    ProjectRewrite,
    RewriteResumeRequest,
    RewriteResumeResponse,
)

logger = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)

_PLACEHOLDER_KEYS = {"", "your-gemini-api-key", "changeme", "replace-me"}

_ACTION_VERB_MAP: dict[str, str] = {
    "worked on": "Engineered",
    "worked with": "Collaborated using",
    "helped with": "Supported and delivered",
    "assisted with": "Partnered to execute",
    "responsible for": "Led",
    "worked": "Executed",
    "helped": "Collaborated to deliver",
    "made": "Designed and built",
    "did": "Executed",
    "changed": "Optimized",
    "fixed": "Diagnosed and resolved",
    "managed": "Directed",
    "created": "Architected",
    "built": "Developed",
    "handled": "Orchestrated",
    "assisted": "Partnered to deliver",
}

_KNOWN_SKILL_PATTERNS: list[tuple[str, str]] = [
    (r"\bpython\b", "Python"),
    (r"\bfastapi\b", "FastAPI"),
    (r"\bdjango\b", "Django"),
    (r"\bflask\b", "Flask"),
    (r"\btypescript\b", "TypeScript"),
    (r"\bjavascript\b", "JavaScript"),
    (r"\breact(?:\.js|js)?\b", "React"),
    (r"\bnext\.?js\b", "Next.js"),
    (r"\bnode\.?js\b", "Node.js"),
    (r"\bpostgresql\b|\bpostgres\b", "PostgreSQL"),
    (r"\bsql\b", "SQL"),
    (r"\bmongodb\b", "MongoDB"),
    (r"\bredis\b", "Redis"),
    (r"\bdocker\b", "Docker"),
    (r"\bkubernetes\b|\bk8s\b", "Kubernetes"),
    (r"\baws\b|amazon web services", "AWS"),
    (r"\bgcp\b|google cloud", "Google Cloud"),
    (r"\bazure\b", "Azure"),
    (r"\bterraform\b", "Terraform"),
    (r"\bci/cd\b", "CI/CD"),
    (r"\bgit\b", "Git"),
    (r"\bmachine learning\b", "Machine Learning"),
    (r"\bdeep learning\b", "Deep Learning"),
    (r"\btensorflow\b", "TensorFlow"),
    (r"\bpytorch\b", "PyTorch"),
    (r"\bscikit-learn\b|\bsklearn\b", "scikit-learn"),
    (r"\bnlp\b|natural language processing", "NLP"),
    (r"\bpandas\b", "Pandas"),
    (r"\bnumpy\b", "NumPy"),
    (r"\btableau\b", "Tableau"),
    (r"\bpower\s?bi\b", "Power BI"),
    (r"\bfigma\b", "Figma"),
    (r"\bseo\b", "SEO"),
    (r"\bgoogle analytics\b", "Google Analytics"),
    (r"\bfinancial modeling\b", "Financial Modeling"),
    (r"\bexcel\b", "Excel"),
    (r"\bagile\b", "Agile"),
    (r"\bscrum\b", "Scrum"),
    (r"\bjava\b", "Java"),
    (r"\bc\+\+\b", "C++"),
    (r"\bgo\b|\bgolang\b", "Go"),
    (r"\brust\b", "Rust"),
    (r"\bgraphql\b", "GraphQL"),
    (r"\brest(?:ful)? apis?\b", "REST APIs"),
    (r"\bmicroservices\b", "Microservices"),
    (r"\bsystem design\b", "System Design"),
]


class _GeminiUnavailableError(Exception):
    """Raised when Gemini cannot fulfill a request so the caller uses fallback logic."""


# Internal structured output schemas for Gemini JSON mode (exclude API metadata fields)
class _GeminiEnhanceBulletPayload(BaseModel):
    enhanced_text: str
    improvements_made: list[str] = Field(default_factory=list)


class _GeminiGenerateSummaryPayload(BaseModel):
    options: list[str] = Field(min_length=1, max_length=5)


class _GeminiAnalyzeJdPayload(BaseModel):
    target_role: str
    seniority_level: str
    required_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)
    core_responsibilities: list[str] = Field(default_factory=list)
    key_themes: list[str] = Field(default_factory=list)
    tailoring_tips: list[str] = Field(default_factory=list)


class _GeminiImproveResumePayload(BaseModel):
    overall_assessment: str
    suggestions: list[ImprovementSuggestion] = Field(default_factory=list)
    priority_keywords: list[str] = Field(default_factory=list)


class _GeminiRewriteResumePayload(BaseModel):
    summary: str
    skills: str
    experience_rewrites: list[ExperienceRewrite] = Field(default_factory=list)
    project_rewrites: list[ProjectRewrite] = Field(default_factory=list)
    notes: list[str] = Field(default_factory=list)


def get_candidate_models(settings: Settings) -> list[str]:
    """Return ordered, deduplicated Gemini model candidates."""
    raw_items = [settings.GEMINI_MODEL] + [
        item.strip() for item in (settings.GEMINI_FALLBACK_MODELS or "").split(",") if item.strip()
    ]
    deduped: list[str] = []
    for model in raw_items:
        clean = model.removeprefix("models/").strip()
        if clean and clean not in deduped:
            deduped.append(clean)
    return deduped or ["gemini-3.5-flash-lite"]


def is_gemini_configured(settings: Settings | None = None) -> bool:
    cfg = settings or get_settings()
    key = (cfg.GEMINI_API_KEY or "").strip()
    return bool(key) and key.lower() not in _PLACEHOLDER_KEYS


def get_ai_status(settings: Settings | None = None) -> AiStatusResponse:
    cfg = settings or get_settings()
    models = get_candidate_models(cfg)
    return AiStatusResponse(
        gemini_configured=is_gemini_configured(cfg),
        primary_model=models[0],
        fallback_models=models[1:],
    )


def _strip_json_fences(raw_text: str) -> str:
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _classify_api_error(exc: Exception) -> tuple[bool, str]:
    """Return (should_try_next_model, concise_user_safe_reason)."""
    if isinstance(exc, genai_errors.APIError):
        code = getattr(exc, "code", None)
        status = str(getattr(exc, "status", "") or "").upper()
        if code == 404 or status == "NOT_FOUND":
            return True, "Configured Gemini model unavailable."
        if code in (401, 403) or status in {"UNAUTHENTICATED", "PERMISSION_DENIED"}:
            return False, "Gemini authentication failed; verify GEMINI_API_KEY in backend/.env."
        if code == 429 or status == "RESOURCE_EXHAUSTED":
            return True, "Gemini rate limit or quota reached; using deterministic fallback."
        return True, f"Gemini API temporarily unavailable (status {code or status or 'error'})."

    name = exc.__class__.__name__.lower()
    if "timeout" in name or "timedout" in str(exc).lower():
        return True, "Gemini request timed out; using deterministic fallback."
    if "connect" in name or "protocol" in name:
        return True, "Transient network error reaching Gemini; using deterministic fallback."
    return False, "Gemini service unreachable; using deterministic fallback."


def _generate_structured_json(
    schema_cls: type[T],
    system_instruction: str,
    user_prompt: str,
    settings: Settings | None = None,
) -> tuple[T, str]:
    """Call Gemini with structured JSON output and validate against a Pydantic model."""
    cfg = settings or get_settings()
    if not is_gemini_configured(cfg):
        raise _GeminiUnavailableError("GEMINI_API_KEY is not configured; using deterministic fallback.")

    timeout_ms = max(5000, int(cfg.GEMINI_TIMEOUT_SECONDS * 1000))
    client = genai.Client(
        api_key=cfg.GEMINI_API_KEY.strip(),
        http_options=genai_types.HttpOptions(timeout=timeout_ms),
    )

    last_reason = "Gemini failed to produce a valid structured response."
    for model_name in get_candidate_models(cfg):
        for attempt in range(2):
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=user_prompt,
                    config=genai_types.GenerateContentConfig(
                        system_instruction=system_instruction,
                        temperature=0.35,
                        response_mime_type="application/json",
                        response_schema=schema_cls,
                    ),
                )
                if response.parsed is not None:
                    parsed = (
                        response.parsed
                        if isinstance(response.parsed, schema_cls)
                        else schema_cls.model_validate(response.parsed)
                    )
                    return parsed, model_name

                raw_text = response.text or ""
                if not raw_text.strip():
                    last_reason = "Gemini returned an empty response; using deterministic fallback."
                    break

                data = json.loads(_strip_json_fences(raw_text))
                return schema_cls.model_validate(data), model_name
            except (ValidationError, json.JSONDecodeError) as exc:
                logger.warning("Gemini JSON validation failed for %s: %s", model_name, exc.__class__.__name__)
                last_reason = "Gemini returned malformed structured output; using deterministic fallback."
                break
            except Exception as exc:  # pragma: no cover - network/SDK failure paths tested via mocks
                logger.warning("Gemini request failed for %s (attempt %s): %s", model_name, attempt + 1, exc.__class__.__name__)
                retry_next, reason = _classify_api_error(exc)
                last_reason = reason
                if not retry_next:
                    raise _GeminiUnavailableError(last_reason)
                if attempt == 0 and any(k in reason.lower() for k in ("rate limit", "timed out", "transient", "temporarily")):
                    if not os.getenv("PYTEST_CURRENT_TEST"):
                        time.sleep(0.4)
                    continue
                break

    raise _GeminiUnavailableError(last_reason)


# ---------------------------------------------------------------------------
# Deterministic fallbacks (honest, non-hallucinatory, never claim AI authorship)
# ---------------------------------------------------------------------------

def _fallback_enhance_bullet(req: EnhanceBulletRequest, reason: str) -> EnhanceBulletResponse:
    lines = [line.strip() for line in req.text.splitlines() if line.strip()]
    enhanced_lines: list[str] = []
    improvements: list[str] = []

    for line in lines:
        clean = re.sub(r"^[•\-*]+\s*", "", line).strip()
        if not clean:
            continue
        replaced = False
        for weak, strong in _ACTION_VERB_MAP.items():
            pattern = re.compile(rf"^\s*{re.escape(weak)}\b", re.IGNORECASE)
            if pattern.search(clean):
                clean = pattern.sub(strong, clean, count=1).strip()
                replaced = True
                break
        if replaced and "Replaced passive opening verb with strong action verb." not in improvements:
            improvements.append("Replaced passive opening verb with strong action verb.")

        clean = clean[0].upper() + clean[1:] if clean else clean
        if not clean.endswith("."):
            clean += "."
        enhanced_lines.append(f"• {clean}")

    if req.target_role or req.role:
        improvements.append("Normalized bullet formatting for ATS readability without inventing metrics.")
    elif not improvements:
        improvements.append("Standardized bullet punctuation and capitalization.")

    return EnhanceBulletResponse(
        enhanced_text="\n".join(enhanced_lines) if enhanced_lines else req.text.strip(),
        improvements_made=improvements,
        source="fallback",
        model_used=None,
        fallback_reason=reason,
        warnings=[reason],
    )


def _extract_skills_from_text(text: str) -> list[str]:
    found: list[str] = []
    for pattern, canonical in _KNOWN_SKILL_PATTERNS:
        if re.search(pattern, text, re.IGNORECASE) and canonical not in found:
            found.append(canonical)
    return found


def _fallback_generate_summary(req: GenerateSummaryRequest, reason: str) -> GenerateSummaryResponse:
    role = req.target_role.strip() or "Professional"
    skill_items = [s.strip() for s in req.skills.split(",") if s.strip()]
    top_skills = ", ".join(skill_items[:5]) if skill_items else "domain expertise, problem solving, and cross-functional delivery"
    exp_phrase = f"{req.years_experience}+ years of experience" if req.years_experience > 0 else "hands-on project and domain experience"
    highlight = (
        f" Key track record includes {req.experience_highlights[0].strip().rstrip('.')}."
        if req.experience_highlights and req.experience_highlights[0].strip()
        else ""
    )

    options = [
        f"Results-focused {role} with {exp_phrase} specializing in {top_skills}.{highlight} Committed to reliable execution, measurable quality, and clear cross-functional collaboration.",
        f"{role} offering practical proficiency across {top_skills}. Adept at turning complex requirements into maintainable deliverables, improving team workflows, and shipping high-value initiatives on schedule.",
        f"Adaptable {role} combining {top_skills} with structured analytical execution. Focused on building scalable systems, elevating product quality, and supporting organizational goals.",
    ]
    return GenerateSummaryResponse(
        options=options,
        source="fallback",
        model_used=None,
        fallback_reason=reason,
        warnings=[reason],
    )


def _fallback_analyze_jd(req: AnalyzeJdRequest, reason: str) -> AnalyzeJdResponse:
    jd_text = req.job_description
    skills = _extract_skills_from_text(jd_text)

    lower_jd = jd_text.lower()
    if any(k in lower_jd for k in ("staff", "principal", "director", "vp", "head of")):
        seniority = "Staff / Principal / Leadership"
    elif any(k in lower_jd for k in ("senior", "lead", "5+ years", "6+ years", "7+ years")):
        seniority = "Senior"
    elif any(k in lower_jd for k in ("intern", "entry", "junior", "graduate", "0-2 years")):
        seniority = "Entry / Junior"
    else:
        seniority = "Mid-Level"

    required_skills: list[str] = []
    preferred_skills: list[str] = []
    preferred_split = re.split(r"(?:preferred|nice to have|bonus|plus)\s*:?", jd_text, maxsplit=1, flags=re.IGNORECASE)
    if len(preferred_split) == 2:
        req_text, pref_text = preferred_split
        required_skills = _extract_skills_from_text(req_text)
        preferred_skills = [s for s in _extract_skills_from_text(pref_text) if s not in required_skills]
    else:
        required_skills = skills[:10]
        preferred_skills = skills[10:16]

    bullet_lines = [
        re.sub(r"^[•\-*\d.)]+\s*", "", line).strip()
        for line in jd_text.splitlines()
        if len(line.strip()) > 25 and not line.strip().endswith(":")
    ]
    responsibilities = bullet_lines[:5]

    inferred_role = req.target_role or "Target Role"
    if not req.target_role:
        first_line = jd_text.strip().splitlines()[0].strip()
        if 3 <= len(first_line) <= 70:
            inferred_role = first_line

    return AnalyzeJdResponse(
        target_role=inferred_role,
        seniority_level=seniority,
        required_skills=required_skills,
        preferred_skills=preferred_skills,
        core_responsibilities=responsibilities,
        key_themes=required_skills[:5] or ["Technical execution", "Cross-functional collaboration"],
        tailoring_tips=[
            "Mirror verified required skills in your Skills section and work bullets where accurate.",
            "Quantify scale, latency, revenue, or delivery speed for your most relevant achievements.",
            "Lead your summary with your target seniority and top 3–4 matching competencies.",
        ],
        source="fallback",
        model_used=None,
        fallback_reason=reason,
        warnings=[reason],
    )


def _fallback_improve_resume(req: ImproveResumeRequest, reason: str) -> ImproveResumeResponse:
    data = req.resume_data or {}
    suggestions: list[ImprovementSuggestion] = []

    summary = str(data.get("summary") or "").strip()
    if len(summary) < 60:
        suggestions.append(
            ImprovementSuggestion(
                section="summary",
                priority="high",
                issue="Professional summary is missing or too brief.",
                suggestion="Write a focused 2–4 sentence summary highlighting your target role, core skills, and measurable impact.",
                example_rewrite=None,
            )
        )

    skills_raw = str(data.get("skills") or "").strip()
    skill_list = [s.strip() for s in skills_raw.split(",") if s.strip()]
    if len(skill_list) < 5:
        suggestions.append(
            ImprovementSuggestion(
                section="skills",
                priority="high",
                issue="Few structured skills listed.",
                suggestion="List 8–14 relevant technical, analytical, and domain skills separated by commas.",
                example_rewrite=None,
            )
        )

    experiences = data.get("experience") if isinstance(data.get("experience"), list) else []
    if not experiences:
        suggestions.append(
            ImprovementSuggestion(
                section="experience",
                priority="medium",
                issue="No work experience entries provided.",
                suggestion="Add internships, freelance engagements, or full-time roles with 2–4 bullet achievements each.",
                example_rewrite=None,
            )
        )
    else:
        has_metrics = any(
            bool(re.search(r"\d+%|\$\d+|\d+\+|\d+ms|\d+x", str(exp.get("desc") or "")))
            for exp in experiences
            if isinstance(exp, dict)
        )
        if not has_metrics:
            suggestions.append(
                ImprovementSuggestion(
                    section="experience",
                    priority="high",
                    issue="Experience bullets lack quantifiable outcomes.",
                    suggestion="Include verified metrics such as % improvement, users served, cost saved, or cycle-time reduction.",
                    example_rewrite="• Optimized API database queries, reducing p95 latency by 35% across 50K daily requests.",
                )
            )

    missing_contact = [field for field in ("email", "phone", "location") if not str(data.get(field) or "").strip()]
    if missing_contact:
        suggestions.append(
            ImprovementSuggestion(
                section="contact",
                priority="medium",
                issue=f"Missing contact field(s): {', '.join(missing_contact)}.",
                suggestion="Complete core contact details so recruiters and ATS parsers can reach you cleanly.",
                example_rewrite=None,
            )
        )

    priority_keywords: list[str] = []
    if req.job_description:
        jd_skills = _extract_skills_from_text(req.job_description)
        lower_resume = json.dumps(data).lower()
        priority_keywords = [skill for skill in jd_skills if skill.lower() not in lower_resume][:10]
        if priority_keywords:
            suggestions.append(
                ImprovementSuggestion(
                    section="jd_alignment",
                    priority="high",
                    issue="Target job description keywords are absent from your resume draft.",
                    suggestion=(
                        f"Only if genuinely supported by your real experience, surface terms such as: "
                        f"{', '.join(priority_keywords[:6])}. Never add skills you do not possess."
                    ),
                    example_rewrite=None,
                )
            )

    return ImproveResumeResponse(
        overall_assessment=(
            f"Rule-based audit completed for {req.target_role or 'your resume'}. "
            f"Found {len(suggestions)} prioritized improvement opportunity/opportunities."
        ),
        suggestions=suggestions,
        priority_keywords=priority_keywords,
        source="fallback",
        model_used=None,
        fallback_reason=reason,
        warnings=[reason],
    )


def _fallback_rewrite_resume(req: RewriteResumeRequest, reason: str) -> RewriteResumeResponse:
    data = req.resume_data or {}
    role = (req.target_role or data.get("targetJobTitle") or "Professional").strip()
    skills_raw = str(data.get("skills") or "")
    existing_skills = [s.strip() for s in skills_raw.split(",") if s.strip()]

    summary_res = _fallback_generate_summary(
        GenerateSummaryRequest(
            target_role=role,
            skills=", ".join(existing_skills),
            experience_highlights=[
                f"{exp.get('role', '')} at {exp.get('company', '')}"
                for exp in (data.get("experience") or [])[:2]
                if isinstance(exp, dict) and (exp.get("role") or exp.get("company"))
            ],
            job_description=req.job_description,
        ),
        reason,
    )

    exp_rewrites: list[ExperienceRewrite] = []
    for idx, exp in enumerate(data.get("experience") or []):
        if not isinstance(exp, dict):
            continue
        desc = str(exp.get("desc") or "").strip()
        rewritten = (
            _fallback_enhance_bullet(
                EnhanceBulletRequest(text=desc, role=str(exp.get("role") or ""), target_role=role),
                reason,
            ).enhanced_text
            if desc
            else ""
        )
        exp_rewrites.append(
            ExperienceRewrite(
                index=idx,
                role=str(exp.get("role") or ""),
                company=str(exp.get("company") or ""),
                rewritten_desc=rewritten,
            )
        )

    proj_rewrites: list[ProjectRewrite] = []
    for idx, proj in enumerate(data.get("projects") or []):
        if not isinstance(proj, dict):
            continue
        desc = str(proj.get("desc") or "").strip()
        rewritten = (
            _fallback_enhance_bullet(
                EnhanceBulletRequest(text=desc, role=str(proj.get("name") or ""), context_type="project"),
                reason,
            ).enhanced_text
            if desc
            else ""
        )
        proj_rewrites.append(
            ProjectRewrite(
                index=idx,
                name=str(proj.get("name") or ""),
                rewritten_desc=rewritten,
            )
        )

    return RewriteResumeResponse(
        summary=str(data.get("summary") or "").strip() or summary_res.options[0],
        skills=", ".join(existing_skills) if existing_skills else skills_raw,
        experience_rewrites=exp_rewrites,
        project_rewrites=proj_rewrites,
        notes=[
            "Standardized experience and project bullets with action verbs without altering factual history.",
        ],
        source="fallback",
        model_used=None,
        fallback_reason=reason,
        warnings=[reason],
    )


# ---------------------------------------------------------------------------
# Public service functions called by FastAPI routes
# ---------------------------------------------------------------------------

def enhance_bullet(req: EnhanceBulletRequest, settings: Settings | None = None) -> EnhanceBulletResponse:
    system = (
        "You are an expert executive resume editor. Rewrite resume bullet points to be concise, "
        "impact-oriented, and ATS-readable starting each line with a bullet '• ' and strong action verb. "
        "CRITICAL RULE: Never invent companies, titles, tools, or fake numerical metrics not implied by the input. "
        "Keep every line factual to what the candidate provided."
    )
    prompt = (
        f"Context Type: {req.context_type}\n"
        f"Current Role/Project Name: {req.role or 'Not specified'}\n"
        f"Target Role: {req.target_role or 'Not specified'}\n"
        f"Target Job Description Snippet: {(req.job_description or '')[:2000] or 'None'}\n\n"
        f"Input Text to Rewrite:\n{req.text}\n\n"
        "Return JSON with 'enhanced_text' (newline-separated '• ...' bullets) and 'improvements_made' (2-4 concise notes)."
    )
    try:
        parsed, model_name = _generate_structured_json(_GeminiEnhanceBulletPayload, system, prompt, settings)
        return EnhanceBulletResponse(
            enhanced_text=parsed.enhanced_text.strip(),
            improvements_made=parsed.improvements_made,
            source="gemini",
            model_used=model_name,
        )
    except _GeminiUnavailableError as exc:
        return _fallback_enhance_bullet(req, str(exc))


def generate_summary(req: GenerateSummaryRequest, settings: Settings | None = None) -> GenerateSummaryResponse:
    system = (
        "You are a senior career strategist. Write 3 distinct, ATS-friendly professional resume summaries "
        "(each 2–4 sentences, ~45–70 words, no first-person 'I/my', no clichés). "
        "Tailor to the target role and provided skills/highlights without fabricating unverified achievements."
    )
    highlights = "\n".join(f"- {h}" for h in req.experience_highlights[:6] if h.strip()) or "None provided"
    prompt = (
        f"Target Role: {req.target_role}\n"
        f"Approximate Experience Years: {req.years_experience}\n"
        f"Candidate Skills: {req.skills or 'Not provided'}\n"
        f"Experience Highlights:\n{highlights}\n"
        f"Job Description Context: {(req.job_description or '')[:2000] or 'None'}\n\n"
        "Return JSON with 'options': an array of exactly 3 varied summary strings."
    )
    try:
        parsed, model_name = _generate_structured_json(_GeminiGenerateSummaryPayload, system, prompt, settings)
        options = [opt.strip() for opt in parsed.options if opt.strip()][:3]
        if not options:
            return _fallback_generate_summary(req, "Gemini returned empty summary options; using deterministic fallback.")
        return GenerateSummaryResponse(
            options=options,
            source="gemini",
            model_used=model_name,
        )
    except _GeminiUnavailableError as exc:
        return _fallback_generate_summary(req, str(exc))


def analyze_job_description(req: AnalyzeJdRequest, settings: Settings | None = None) -> AnalyzeJdResponse:
    system = (
        "You are an expert technical recruiter and talent analyst. Extract accurate, non-duplicated skills, "
        "responsibilities, seniority expectations, and actionable resume-tailoring guidance from the Job Description."
    )
    prompt = (
        f"Target Role Override: {req.target_role or 'Infer from JD'}\n"
        f"Job Description:\n{req.job_description[:12000]}\n\n"
        "Return clean JSON matching the schema with concise, concrete skills (no sentence fragments in skill lists)."
    )
    try:
        parsed, model_name = _generate_structured_json(_GeminiAnalyzeJdPayload, system, prompt, settings)
        return AnalyzeJdResponse(
            target_role=parsed.target_role.strip() or (req.target_role or "Target Role"),
            seniority_level=parsed.seniority_level.strip() or "Mid-Level",
            required_skills=parsed.required_skills[:20],
            preferred_skills=parsed.preferred_skills[:15],
            core_responsibilities=parsed.core_responsibilities[:10],
            key_themes=parsed.key_themes[:8],
            tailoring_tips=parsed.tailoring_tips[:8],
            source="gemini",
            model_used=model_name,
        )
    except _GeminiUnavailableError as exc:
        return _fallback_analyze_jd(req, str(exc))


def improve_resume(req: ImproveResumeRequest, settings: Settings | None = None) -> ImproveResumeResponse:
    system = (
        "You are a senior hiring manager and ATS readability reviewer. Audit the provided structured resume JSON "
        "and give candid, concrete, high-signal improvement suggestions prioritized as high/medium/low. "
        "Never invent fake employment, never suggest adding skills the candidate does not possess, "
        "never generate a numerical ATS score, and never claim to bypass proprietary ATS products."
    )
    resume_snapshot = json.dumps(req.resume_data or {}, ensure_ascii=False)[:10000]
    prompt = (
        f"Target Role: {req.target_role or req.resume_data.get('targetJobTitle') or 'General'}\n"
        f"Job Description (optional):\n{(req.job_description or '')[:4000] or 'None'}\n\n"
        f"Candidate Resume JSON:\n{resume_snapshot}\n\n"
        "Return overall_assessment, 3-8 actionable suggestions with optional example_rewrite, and priority_keywords missing from the draft."
    )
    try:
        parsed, model_name = _generate_structured_json(_GeminiImproveResumePayload, system, prompt, settings)
        return ImproveResumeResponse(
            overall_assessment=parsed.overall_assessment.strip(),
            suggestions=parsed.suggestions[:10],
            priority_keywords=parsed.priority_keywords[:15],
            source="gemini",
            model_used=model_name,
        )
    except _GeminiUnavailableError as exc:
        return _fallback_improve_resume(req, str(exc))


def rewrite_resume_for_role(req: RewriteResumeRequest, settings: Settings | None = None) -> RewriteResumeResponse:
    system = (
        "You are a professional resume writer. Tailor and rewrite the candidate's existing summary, skills grouping, "
        "experience descriptions, and project descriptions toward the target role and optional job description. "
        "CRITICAL RULE: Preserve factual employment dates, companies, roles, and project ownership — NEVER fabricate "
        "employers, degrees, or fake numbers."
    )
    resume_snapshot = json.dumps(req.resume_data or {}, ensure_ascii=False)[:10000]
    prompt = (
        f"Target Role: {req.target_role or req.resume_data.get('targetJobTitle') or 'Professional'}\n"
        f"Job Description:\n{(req.job_description or '')[:4500] or 'None'}\n\n"
        f"Candidate Resume JSON:\n{resume_snapshot}\n\n"
        "Keep array indices aligned with experience[index] and projects[index] from the input JSON."
    )
    try:
        parsed, model_name = _generate_structured_json(_GeminiRewriteResumePayload, system, prompt, settings)
        return RewriteResumeResponse(
            summary=parsed.summary.strip(),
            skills=parsed.skills.strip(),
            experience_rewrites=parsed.experience_rewrites,
            project_rewrites=parsed.project_rewrites,
            notes=parsed.notes[:6],
            source="gemini",
            model_used=model_name,
        )
    except _GeminiUnavailableError as exc:
        return _fallback_rewrite_resume(req, str(exc))
