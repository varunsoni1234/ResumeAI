import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_authenticated_user, get_current_user
from app.core.database import get_db
from app.core.rate_limit import rate_limit_dependency
from app.models.resume import Resume
from app.models.user import User
from app.schemas.generation import ResumeGenerateRequest, ResumeGenerateResponse
from app.schemas.resume import ResumeCreate, ResumeOut, ResumeUpdate
from app.services import resume_generator

router = APIRouter()


def _get_owned_resume(resume_id: uuid.UUID, user: User, db: Session) -> Resume:
    resume = db.scalar(
        select(Resume).where(Resume.id == resume_id, Resume.user_id == user.id)
    )
    if not resume:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Resume not found.",
        )
    return resume


@router.get("", response_model=list[ResumeOut])
def list_resumes(
    current_user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
) -> list[Resume]:
    """List all resumes owned by the authenticated user for dashboard viewing."""
    return list(
        db.scalars(
            select(Resume)
            .where(Resume.user_id == current_user.id)
            .order_by(Resume.updated_at.desc())
        ).all()
    )


@router.post("", response_model=ResumeOut, status_code=status.HTTP_201_CREATED)
def create_resume(
    payload: ResumeCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Resume:
    """Create a new resume for the authenticated user."""
    resume = Resume(
        user_id=current_user.id,
        title=payload.title.strip() or "Untitled Resume",
        theme=payload.theme,
        data=payload.data,
        styling=payload.styling,
        target_role=payload.target_role,
        last_ats_score=payload.last_ats_score,
        is_public=payload.is_public,
    )
    db.add(resume)
    db.commit()
    db.refresh(resume)
    return resume


@router.post(
    "/generate",
    response_model=ResumeGenerateResponse,
    dependencies=[Depends(rate_limit_dependency("resume-generate", max_requests=20, window_seconds=60))],
)
def generate_resume_endpoint(
    payload: ResumeGenerateRequest,
    _current_user: User = Depends(get_current_user),
) -> ResumeGenerateResponse:
    """
    Combine candidate input, portfolio URL extraction, NLP keyword matching, and Gemini AI
    to generate a job-specific ATS-aligned resume draft with live ATS score evaluation.
    """
    return resume_generator.generate_tailored_resume(payload)


@router.get("/{resume_id}", response_model=ResumeOut)
def get_resume(
    resume_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Resume:
    """Fetch a single resume owned by the authenticated user."""
    return _get_owned_resume(resume_id, current_user, db)


@router.patch("/{resume_id}", response_model=ResumeOut)
def update_resume(
    resume_id: uuid.UUID,
    payload: ResumeUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Resume:
    """Update fields on an owned resume."""
    resume = _get_owned_resume(resume_id, current_user, db)
    updates = payload.model_dump(exclude_unset=True)
    for field, value in updates.items():
        if field == "title" and isinstance(value, str):
            value = value.strip() or resume.title
        setattr(resume, field, value)

    db.add(resume)
    db.commit()
    db.refresh(resume)
    return resume


@router.post("/{resume_id}/duplicate", response_model=ResumeOut, status_code=status.HTTP_201_CREATED)
def duplicate_resume(
    resume_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Resume:
    """Clone an owned resume into a new record."""
    source = _get_owned_resume(resume_id, current_user, db)
    clone = Resume(
        user_id=current_user.id,
        title=f"{source.title} (Copy)",
        theme=source.theme,
        data=dict(source.data or {}),
        styling=dict(source.styling or {}),
        target_role=source.target_role,
        last_ats_score=source.last_ats_score,
        is_public=False,
    )
    db.add(clone)
    db.commit()
    db.refresh(clone)
    return clone


@router.delete("/{resume_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_resume(
    resume_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    """Delete an owned resume."""
    resume = _get_owned_resume(resume_id, current_user, db)
    db.delete(resume)
    db.commit()
