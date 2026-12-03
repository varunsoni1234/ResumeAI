from fastapi import APIRouter, Depends

from app.api.deps import get_current_user
from app.core.rate_limit import rate_limit_dependency
from app.models.user import User
from app.schemas.ai import (
    AiStatusResponse,
    AnalyzeJdRequest,
    AnalyzeJdResponse,
    EnhanceBulletRequest,
    EnhanceBulletResponse,
    GenerateSummaryRequest,
    GenerateSummaryResponse,
    ImproveResumeRequest,
    ImproveResumeResponse,
    RewriteResumeRequest,
    RewriteResumeResponse,
)
from app.services import gemini_service

router = APIRouter(
    dependencies=[Depends(rate_limit_dependency("ai", max_requests=25, window_seconds=60))]
)


@router.get("/status", response_model=AiStatusResponse)
def ai_status(_current_user: User = Depends(get_current_user)) -> AiStatusResponse:
    """Return Gemini AI readiness without exposing credentials."""
    return gemini_service.get_ai_status()


@router.post("/enhance-bullet", response_model=EnhanceBulletResponse)
def enhance_bullet_endpoint(
    payload: EnhanceBulletRequest,
    _current_user: User = Depends(get_current_user),
) -> EnhanceBulletResponse:
    """Rewrite bullet points with Gemini AI and safe deterministic fallback."""
    return gemini_service.enhance_bullet(payload)


@router.post("/generate-summary", response_model=GenerateSummaryResponse)
def generate_summary_endpoint(
    payload: GenerateSummaryRequest,
    _current_user: User = Depends(get_current_user),
) -> GenerateSummaryResponse:
    """Generate 3 tailored executive resume summaries."""
    return gemini_service.generate_summary(payload)


@router.post("/analyze-jd", response_model=AnalyzeJdResponse)
def analyze_jd_endpoint(
    payload: AnalyzeJdRequest,
    _current_user: User = Depends(get_current_user),
) -> AnalyzeJdResponse:
    """Extract required skills, seniority, and tailoring tips from a job description."""
    return gemini_service.analyze_job_description(payload)


@router.post("/improve-resume", response_model=ImproveResumeResponse)
def improve_resume_endpoint(
    payload: ImproveResumeRequest,
    _current_user: User = Depends(get_current_user),
) -> ImproveResumeResponse:
    """Return prioritized section-level improvement suggestions for a resume draft."""
    return gemini_service.improve_resume(payload)


@router.post("/rewrite-resume", response_model=RewriteResumeResponse)
def rewrite_resume_endpoint(
    payload: RewriteResumeRequest,
    _current_user: User = Depends(get_current_user),
) -> RewriteResumeResponse:
    """Rewrite summary, skills, experience, and project descriptions toward a role/JD."""
    return gemini_service.rewrite_resume_for_role(payload)
