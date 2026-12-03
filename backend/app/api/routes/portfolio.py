from fastapi import APIRouter, Depends, HTTPException, status

from app.api.deps import get_current_user
from app.models.user import User
from app.schemas.portfolio import PortfolioExtractRequest, PortfolioExtractResponse
from app.services import portfolio_extractor

router = APIRouter()


@router.post("/extract", response_model=PortfolioExtractResponse)
def extract_portfolio_endpoint(
    payload: PortfolioExtractRequest,
    _current_user: User = Depends(get_current_user),
) -> PortfolioExtractResponse:
    """
    Extract skills, projects, and experience from public GitHub profiles,
    permitted-access-only LinkedIn metadata, personal portfolio URLs, or pasted text.
    """
    has_any_input = any(
        bool((val or "").strip())
        for val in (
            payload.github,
            payload.linkedin,
            payload.portfolio,
            payload.website,
            payload.pasted_text,
        )
    )
    if not has_any_input:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Provide at least one public URL or pasted profile text to extract.",
        )

    return portfolio_extractor.extract_portfolio(payload)
