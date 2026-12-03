from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_authenticated_user, get_current_user
from app.core.database import get_db
from app.models.resume import Resume
from app.models.user import User
from app.schemas.user import UserOut, UserProfileUpdate

router = APIRouter()


def _serialize_user_with_stats(user: User, db: Session) -> UserOut:
    resume_count = db.scalar(
        select(func.count(Resume.id)).where(Resume.user_id == user.id)
    ) or 0
    user_out = UserOut.model_validate(user)
    user_out.resume_count = resume_count
    return user_out


@router.get("/me", response_model=UserOut)
def get_me(
    current_user: User = Depends(get_authenticated_user),
    db: Session = Depends(get_db),
) -> UserOut:
    """Return the authenticated user's synced database profile (including active/inactive status)."""
    return _serialize_user_with_stats(current_user, db)


@router.patch("/profile", response_model=UserOut)
def update_profile(
    payload: UserProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserOut:
    """Update authenticated user's profile fields."""
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip() or None
    if payload.avatar_url is not None:
        current_user.avatar_url = payload.avatar_url.strip() or None
    if payload.app_theme is not None:
        current_user.app_theme = payload.app_theme

    db.add(current_user)
    db.commit()
    db.refresh(current_user)
    return _serialize_user_with_stats(current_user, db)
