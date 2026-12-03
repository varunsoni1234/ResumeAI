from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.rate_limit import rate_limit_dependency
from app.models.candidate_profile import CandidateProfile
from app.models.user import User
from app.schemas.candidate_profile import (
    CandidateLinks,
    CandidateProfileExtractRequest,
    CandidateProfileOut,
    CandidateProfileUpdate,
    MissingFieldPrompt,
)
from app.schemas.portfolio import PortfolioExtractRequest
from app.services import portfolio_extractor

router = APIRouter()


def _get_or_create_profile(user: User, db: Session) -> CandidateProfile:
    profile = db.scalar(select(CandidateProfile).where(CandidateProfile.user_id == user.id))
    if profile is None:
        profile = CandidateProfile(
            user_id=user.id,
            full_name=user.full_name or None,
            email=user.email or None,
            skills=[],
            experience=[],
            education=[],
            projects=[],
            certifications=[],
            achievements=[],
            languages=[],
            links={"linkedin": "", "github": "", "portfolio": "", "website": ""},
            field_sources={
                "full_name": "user" if user.full_name else "missing",
                "email": "user" if user.email else "missing",
            },
            extraction_sources=[],
        )
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return profile


def _compute_missing_fields(profile: CandidateProfile) -> list[MissingFieldPrompt]:
    missing: list[MissingFieldPrompt] = []
    if not (profile.full_name or "").strip():
        missing.append(
            MissingFieldPrompt(
                field="full_name",
                label="Full Name",
                reason="Required on resume header.",
                required_for_ats=True,
            )
        )
    if not (profile.email or "").strip():
        missing.append(
            MissingFieldPrompt(
                field="email",
                label="Email Address",
                reason="Required for recruiter contact and ATS parsing.",
                required_for_ats=True,
            )
        )
    if not (profile.phone or "").strip():
        missing.append(
            MissingFieldPrompt(
                field="phone",
                label="Phone Number",
                reason="Public profiles do not expose personal phone numbers; enter your real number.",
                required_for_ats=True,
            )
        )
    if not (profile.location or "").strip():
        missing.append(
            MissingFieldPrompt(
                field="location",
                label="Location",
                reason="Helps recruiters match location and hybrid/onsite eligibility.",
                required_for_ats=False,
            )
        )
    if not profile.education:
        missing.append(
            MissingFieldPrompt(
                field="education",
                label="Education",
                reason="Academic degrees/institutions are rarely public on GitHub and must be entered by you.",
                required_for_ats=True,
            )
        )
    if not profile.experience:
        missing.append(
            MissingFieldPrompt(
                field="experience",
                label="Work Experience / Internships",
                reason="Employment roles and dates must come from your verified history.",
                required_for_ats=False,
            )
        )
    return missing


def _serialize_profile(profile: CandidateProfile, warnings: list[str] | None = None) -> CandidateProfileOut:
    raw_links = dict(profile.links or {})
    return CandidateProfileOut(
        id=profile.id,
        user_id=profile.user_id,
        full_name=profile.full_name,
        headline=profile.headline,
        email=profile.email,
        phone=profile.phone,
        location=profile.location,
        summary=profile.summary,
        skills=list(profile.skills or []),
        experience=list(profile.experience or []),
        education=list(profile.education or []),
        projects=list(profile.projects or []),
        certifications=list(profile.certifications or []),
        achievements=list(profile.achievements or []),
        languages=list(profile.languages or []),
        links=CandidateLinks(
            linkedin=str(raw_links.get("linkedin") or ""),
            github=str(raw_links.get("github") or ""),
            portfolio=str(raw_links.get("portfolio") or ""),
            website=str(raw_links.get("website") or ""),
        ),
        field_sources=dict(profile.field_sources or {}),
        extraction_sources=list(profile.extraction_sources or []),
        missing_fields=_compute_missing_fields(profile),
        warnings=warnings or [],
        created_at=profile.created_at,
        updated_at=profile.updated_at,
    )


@router.get("/candidate", response_model=CandidateProfileOut)
def get_candidate_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CandidateProfileOut:
    """Return the authenticated user's centralized validated candidate profile."""
    profile = _get_or_create_profile(current_user, db)
    return _serialize_profile(profile)


@router.put("/candidate", response_model=CandidateProfileOut)
def update_candidate_profile(
    payload: CandidateProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CandidateProfileOut:
    """Update validated user-entered fields on the user's centralized candidate profile."""
    profile = _get_or_create_profile(current_user, db)
    sources = dict(profile.field_sources or {})
    updates = payload.model_dump(exclude_unset=True)

    for scalar in ("full_name", "headline", "email", "phone", "location", "summary"):
        if scalar in updates:
            val = (updates[scalar] or "").strip() or None
            setattr(profile, scalar, val)
            if scalar not in (payload.field_sources or {}):
                sources[scalar] = "user" if val else "missing"

    if "skills" in updates and updates["skills"] is not None:
        dedup_skills: list[str] = []
        seen: set[str] = set()
        for sk in updates["skills"]:
            clean = str(sk).strip()
            if clean and clean.lower() not in seen:
                seen.add(clean.lower())
                dedup_skills.append(clean)
        profile.skills = dedup_skills
        sources["skills"] = "user" if dedup_skills else "missing"

    for list_field in ("experience", "education", "projects", "certifications", "achievements", "languages"):
        if list_field in updates and updates[list_field] is not None:
            setattr(profile, list_field, updates[list_field])
            sources[list_field] = "user" if updates[list_field] else "missing"

    if "links" in updates and updates["links"] is not None:
        profile.links = updates["links"]
        sources["links"] = "user"

    if payload.field_sources:
        sources.update(payload.field_sources)

    profile.field_sources = sources
    db.add(profile)
    db.commit()
    db.refresh(profile)
    return _serialize_profile(profile)


@router.post(
    "/candidate/extract",
    response_model=CandidateProfileOut,
    dependencies=[Depends(rate_limit_dependency("candidate-extract", max_requests=20, window_seconds=60))],
)
def extract_into_candidate_profile(
    payload: CandidateProfileExtractRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CandidateProfileOut:
    """
    Extract real data from GitHub/LinkedIn(permitted)/Portfolio/PastedText and merge cleanly
    into the candidate's centralized profile without silently overwriting manual entries.
    """
    links_in = {
        "github": (payload.github or "").strip(),
        "linkedin": (payload.linkedin or "").strip(),
        "portfolio": (payload.portfolio or "").strip(),
        "website": (payload.website or "").strip(),
    }
    pasted = (payload.pasted_text or "").strip()
    if not any(links_in.values()) and not pasted:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Provide at least one profile URL or pasted text to extract.",
        )

    ext_resp = portfolio_extractor.extract_portfolio(
        PortfolioExtractRequest(
            github=links_in["github"] or None,
            linkedin=links_in["linkedin"] or None,
            portfolio=links_in["portfolio"] or None,
            website=links_in["website"] or None,
            pasted_text=pasted or None,
            use_ai_refinement=payload.use_ai_refinement,
        )
    )

    profile = _get_or_create_profile(current_user, db)
    sources = dict(profile.field_sources or {})
    ext = ext_resp.extracted

    def _apply_scalar(attr: str, extracted_val: str | None) -> None:
        clean_ext = (extracted_val or "").strip()
        if not clean_ext:
            return
        cur_val = (getattr(profile, attr) or "").strip()
        cur_source = sources.get(attr, "")
        # Never overwrite user-entered non-empty fields unless explicitly requested
        if not cur_val or payload.overwrite_existing or cur_source.startswith("extracted"):
            setattr(profile, attr, clean_ext)
            sources[attr] = "extracted"

    _apply_scalar("full_name", ext.name or ext.username)
    _apply_scalar("headline", ext.headline)
    _apply_scalar("email", ext.email)
    _apply_scalar("location", ext.location)
    _apply_scalar("summary", ext.summary)

    # Merge skills preserving existing order + deduplicating
    existing_skills = list(profile.skills or [])
    merged_skills = portfolio_extractor._merge_skills(existing_skills, ext.skills or [])
    if merged_skills != existing_skills:
        sources["skills"] = "merged" if existing_skills else "extracted"
    profile.skills = merged_skills

    # Merge projects
    existing_projects = list(profile.projects or [])
    seen_proj = {str(p.get("name") or "").strip().lower() for p in existing_projects if isinstance(p, dict)}
    added_proj = False
    for p in ext.projects or []:
        if p.name.strip() and p.name.strip().lower() not in seen_proj:
            seen_proj.add(p.name.strip().lower())
            existing_projects.append(
                {"name": p.name, "tech": p.tech, "desc": p.desc, "url": p.url, "source": "extracted"}
            )
            added_proj = True
    if added_proj:
        sources["projects"] = "merged" if len(existing_projects) > len(ext.projects or []) else "extracted"
    profile.projects = existing_projects

    # Merge experience
    existing_exp = list(profile.experience or [])
    seen_exp = {
        (str(e.get("company") or "").strip().lower(), str(e.get("role") or "").strip().lower())
        for e in existing_exp
        if isinstance(e, dict)
    }
    added_exp = False
    for e in ext.experience or []:
        key = (e.company.strip().lower(), e.role.strip().lower())
        if (e.role.strip() or e.desc.strip()) and key not in seen_exp:
            seen_exp.add(key)
            existing_exp.append(
                {"company": e.company, "role": e.role, "period": e.period, "desc": e.desc, "source": "extracted"}
            )
            added_exp = True
    if added_exp:
        sources["experience"] = "merged" if len(existing_exp) > len(ext.experience or []) else "extracted"
    profile.experience = existing_exp

    # Merge education
    existing_edu = list(profile.education or [])
    seen_edu = {
        (str(e.get("school") or "").strip().lower(), str(e.get("degree") or "").strip().lower())
        for e in existing_edu
        if isinstance(e, dict)
    }
    added_edu = False
    for e in ext.education or []:
        key = (e.school.strip().lower(), e.degree.strip().lower())
        if (e.school.strip() or e.degree.strip()) and key not in seen_edu:
            seen_edu.add(key)
            existing_edu.append(
                {"school": e.school, "degree": e.degree, "year": e.year, "source": "extracted"}
            )
            added_edu = True
    if added_edu:
        sources["education"] = "merged" if len(existing_edu) > len(ext.education or []) else "extracted"
    profile.education = existing_edu

    # Update links safely (supplied URLs + discovered links)
    merged_links = dict(profile.links or {})
    for k in ("github", "linkedin", "portfolio", "website"):
        if links_in[k]:
            merged_links[k] = links_in[k]
        elif (ext.discovered_links or {}).get(k) and not merged_links.get(k):
            merged_links[k] = ext.discovered_links[k]
    profile.links = merged_links
    profile.field_sources = sources
    profile.extraction_sources = [s.model_dump() for s in ext_resp.sources]

    db.add(profile)
    db.commit()
    db.refresh(profile)
    return _serialize_profile(profile, warnings=ext_resp.warnings + ext_resp.errors)
