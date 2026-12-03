import uuid
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.ats_evaluation import AtsEvaluation
from app.models.resume import Resume
from app.models.user import User
from app.schemas.ats import AtsEvaluateRequest, AtsEvaluateResponse, AtsHistoryItem
from app.services import ats_engine

router = APIRouter()


@router.get("/weights")
def get_default_weights(_current_user: User = Depends(get_current_user)) -> dict[str, dict[str, int]]:
    """Expose configurable scoring weight presets for transparency and customization."""
    return {
        "jd_matched": ats_engine.DEFAULT_JD_WEIGHTS.normalized_dict(),
        "role_baseline": ats_engine.DEFAULT_ROLE_WEIGHTS.normalized_dict(),
    }


@router.post("/evaluate", response_model=AtsEvaluateResponse)
def evaluate_ats(
    payload: AtsEvaluateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AtsEvaluateResponse:
    """Evaluate a resume using scikit-learn TF-IDF, NLP normalization, and explainable heuristics."""
    target_resume: Resume | None = None
    if payload.resume_id is not None:
        target_resume = db.scalar(
            select(Resume).where(Resume.id == payload.resume_id, Resume.user_id == current_user.id)
        )
        if target_resume is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Resume not found for ATS evaluation.",
            )

    result = ats_engine.evaluate_resume_ats(
        resume_data=payload.resume_data,
        target_role=payload.target_role,
        job_description=payload.job_description,
        weights_override=payload.weights,
    )

    if payload.save_history:
        cleaned_jd = ats_engine.clean_html_text(
            payload.job_description or str(payload.resume_data.get("targetJobDescription") or "")
        )
        record = AtsEvaluation(
            resume_id=target_resume.id if target_resume else None,
            user_id=current_user.id,
            target_role=result.target_role_used,
            job_description=cleaned_jd[:12000] if cleaned_jd else None,
            overall_score=result.overall_score,
            breakdown={
                "mode": result.mode,
                "readiness_band": result.readiness_band,
                "tfidf_cosine_similarity": result.tfidf_cosine_similarity,
                "categories": [c.model_dump() for c in result.categories],
                "matched_keywords": result.matched_keywords,
                "missing_keywords": result.missing_keywords,
                "stuffed_keywords": result.stuffed_keywords,
                "warnings": result.warnings,
                "weights_used": result.weights_used,
                "stats": result.stats,
            },
        )
        db.add(record)
        if target_resume is not None:
            target_resume.last_ats_score = result.overall_score
        db.commit()
        db.refresh(record)

        result.evaluation_id = record.id
        result.created_at = record.created_at

    return result


@router.get("/history", response_model=list[AtsHistoryItem])
def list_ats_history(
    resume_id: uuid.UUID | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[AtsHistoryItem]:
    """List persisted ATS evaluations owned by the current authenticated user."""
    stmt = select(AtsEvaluation).where(AtsEvaluation.user_id == current_user.id)
    if resume_id is not None:
        stmt = stmt.where(AtsEvaluation.resume_id == resume_id)
    rows = db.scalars(stmt.order_by(desc(AtsEvaluation.created_at)).limit(limit)).all()

    items: list[AtsHistoryItem] = []
    for row in rows:
        breakdown = row.breakdown or {}
        items.append(
            AtsHistoryItem(
                id=row.id,
                resume_id=row.resume_id,
                target_role=row.target_role,
                overall_score=row.overall_score,
                mode=str(breakdown.get("mode") or "jd_matched"),
                tfidf_cosine_similarity=breakdown.get("tfidf_cosine_similarity"),
                matched_count=len(breakdown.get("matched_keywords") or []),
                missing_count=len(breakdown.get("missing_keywords") or []),
                created_at=row.created_at,
            )
        )
    return items
