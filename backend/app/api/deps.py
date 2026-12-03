from typing import Callable
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.admin_security import decode_admin_access_token, resolve_admin_from_claims
from app.core.database import get_db
from app.core.firebase import verify_firebase_id_token
from app.models.admin import AdminAccount
from app.models.user import User


bearer_scheme = HTTPBearer(auto_error=False)


def get_token_claims(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> dict:
    """Extract and verify the Bearer Firebase ID token from Authorization header."""
    if not credentials or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid Authorization Bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return verify_firebase_id_token(credentials.credentials)


def get_authenticated_user(
    claims: dict = Depends(get_token_claims),
    db: Session = Depends(get_db),
) -> User:
    """Resolve or provision the PostgreSQL user record for the authenticated Firebase user."""
    firebase_uid: str | None = claims.get("uid") or claims.get("sub")
    email: str | None = claims.get("email")

    if not firebase_uid:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Firebase token is missing user identifier (uid).",
        )

    if not email:
        email = f"{firebase_uid}@firebase.example.com"

    user = db.scalar(select(User).where(User.firebase_uid == firebase_uid))

    if user is None:
        # Link legacy migrated profile row if matching email has no firebase_uid yet
        user = db.scalar(select(User).where(User.email == email))
        if user is not None:
            user.firebase_uid = firebase_uid
            if not user.full_name and claims.get("name"):
                user.full_name = claims.get("name")
            if not user.avatar_url and claims.get("picture"):
                user.avatar_url = claims.get("picture")
        else:
            sign_in_provider = (claims.get("firebase") or {}).get("sign_in_provider")
            user = User(
                firebase_uid=firebase_uid,
                email=email,
                full_name=claims.get("name"),
                avatar_url=claims.get("picture"),
                auth_provider=sign_in_provider,
                role="user",
                is_active=True,
            )
            db.add(user)

        db.commit()
        db.refresh(user)

    return user


def get_current_user(
    current_user: User = Depends(get_authenticated_user),
) -> User:
    """Require an active PostgreSQL user account for resume generation, editing, and feature access."""
    if not current_user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User account is inactive. Resume generation and modifications are disabled.",
        )

    return current_user


def require_roles(*allowed_roles: str) -> Callable[[User], User]:
    """Dependency factory enforcing role-based access control."""

    def _role_guard(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient permissions for this resource.",
            )
        return current_user

    return _role_guard


def require_admin(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> AdminAccount:
    """
    Backend guard enforcing dedicated Admin JWT verification and database role check.
    Normal Firebase user tokens are explicitly rejected on all protected admin routes.
    """
    if not credentials or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing or invalid Admin Bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    claims = decode_admin_access_token(credentials.credentials)
    return resolve_admin_from_claims(claims, db)
