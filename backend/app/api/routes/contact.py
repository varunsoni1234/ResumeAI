from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.rate_limit import rate_limit_dependency
from app.models.contact import ContactSubmission
from app.models.user import User
from app.schemas.contact import ContactCreate, ContactOut

router = APIRouter()


@router.post(
    "",
    response_model=ContactOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit_dependency("contact", max_requests=10, window_seconds=60))],
)
def submit_contact(
    payload: ContactCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ContactSubmission:
    """Persist a contact/support inquiry submitted by an authenticated user."""
    submission = ContactSubmission(
        user_id=current_user.id,
        name=payload.name.strip(),
        email=payload.email.strip(),
        subject=payload.subject.strip(),
        message=payload.message.strip(),
    )
    db.add(submission)
    db.commit()
    db.refresh(submission)
    return submission
