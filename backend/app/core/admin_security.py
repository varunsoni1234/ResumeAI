from __future__ import annotations

from datetime import datetime, timedelta, timezone
import logging
import os
import secrets
import uuid
import bcrypt
from fastapi import HTTPException, status
import jwt
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import Settings, get_settings
from app.models.admin import AdminAccount

logger = logging.getLogger(__name__)

_ADMIN_ROLES = {"admin", "super_admin"}
_EPHEMERAL_TEST_SECRET = secrets.token_urlsafe(48)


def hash_password(plain_password: str) -> str:
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(plain_password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    if not plain_password or not password_hash:
        return False
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), password_hash.encode("utf-8"))
    except Exception:
        return False


def _get_jwt_secret(settings: Settings | None = None) -> str:
    cfg = settings or get_settings()
    configured = (cfg.ADMIN_JWT_SECRET or "").strip()
    if configured and "replace-with" not in configured.lower():
        return configured
    if os.getenv("PYTEST_CURRENT_TEST"):
        return _EPHEMERAL_TEST_SECRET
    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="ADMIN_JWT_SECRET is not configured on backend.",
    )


def create_admin_access_token(
    admin: AdminAccount,
    settings: Settings | None = None,
) -> tuple[str, int]:
    """Issue a signed HS256 JWT exclusively for verified AdminAccount principals."""
    cfg = settings or get_settings()
    secret = _get_jwt_secret(cfg)
    expires_minutes = max(15, int(cfg.ADMIN_JWT_EXPIRE_MINUTES or 480))
    now = datetime.now(timezone.utc)
    exp = now + timedelta(minutes=expires_minutes)
    payload = {
        "sub": str(admin.id),
        "login_id": admin.login_id,
        "role": admin.role,
        "token_use": "admin",
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    token = jwt.encode(payload, secret, algorithm="HS256")
    return token, expires_minutes * 60


def decode_admin_access_token(token: str, settings: Settings | None = None) -> dict:
    """Validate an Admin JWT cleanly; rejects Firebase ID tokens or tampered tokens."""
    secret = _get_jwt_secret(settings)
    try:
        payload = jwt.decode(token, secret, algorithms=["HS256"])
    except jwt.ExpiredSignatureError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Admin session has expired. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except jwt.PyJWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid admin authentication credentials.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if payload.get("token_use") != "admin" or payload.get("role") not in _ADMIN_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin role privileges are required.",
        )

    return payload


def resolve_admin_from_claims(claims: dict, db: Session) -> AdminAccount:
    """Resolve and verify active admin account status against PostgreSQL on every request."""
    raw_id = claims.get("sub")
    try:
        admin_uuid = uuid.UUID(str(raw_id))
    except (TypeError, ValueError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid admin subject claim.",
        )

    admin = db.scalar(select(AdminAccount).where(AdminAccount.id == admin_uuid))
    if not admin:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Admin account not found.",
        )
    if not admin.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Admin account is deactivated.",
        )
    if admin.role not in _ADMIN_ROLES:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Insufficient admin role privileges.",
        )
    return admin


def ensure_initial_admin_seeded(db: Session, settings: Settings | None = None) -> AdminAccount | None:
    """
    Seed the initial admin account idempotently ONLY when admin_accounts has zero rows
    and INITIAL_ADMIN_ID + INITIAL_ADMIN_PASSWORD are configured in backend/.env.
    """
    cfg = settings or get_settings()
    existing_count = db.scalar(select(func.count(AdminAccount.id))) or 0
    if existing_count > 0:
        return None

    login_id = (cfg.INITIAL_ADMIN_ID or "").strip().lower()
    raw_pw = (cfg.INITIAL_ADMIN_PASSWORD or "").strip()
    if not login_id or not raw_pw or "replace-with" in raw_pw.lower():
        return None

    admin = AdminAccount(
        login_id=login_id,
        display_name="Platform Administrator",
        password_hash=hash_password(raw_pw),
        role="admin",
        is_active=True,
        must_change_password=True,
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)
    logger.info("Seeded initial admin account '%s' cleanly.", login_id)
    return admin
