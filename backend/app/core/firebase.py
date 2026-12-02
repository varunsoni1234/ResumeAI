import json
from pathlib import Path
import firebase_admin
from firebase_admin import auth as firebase_auth
from firebase_admin import credentials
from fastapi import HTTPException, status
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token

from app.core.config import BASE_DIR, get_settings

_google_request_adapter = google_requests.Request()


def _resolve_credentials_path(raw_path: str) -> Path:
    candidate = Path(raw_path)
    if not candidate.is_absolute():
        candidate = BASE_DIR / raw_path
    return candidate


def _has_service_account_credentials() -> bool:
    settings = get_settings()
    return bool(settings.FIREBASE_CREDENTIALS_JSON.strip() or settings.FIREBASE_CREDENTIALS_PATH.strip())


def ensure_firebase_initialized() -> firebase_admin.App:
    """Initialize Firebase Admin SDK once when service account credentials are provided."""
    if firebase_admin._apps:
        return firebase_admin.get_app()

    settings = get_settings()

    if settings.FIREBASE_CREDENTIALS_JSON.strip():
        try:
            service_info = json.loads(settings.FIREBASE_CREDENTIALS_JSON)
            cred = credentials.Certificate(service_info)
            return firebase_admin.initialize_app(cred)
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=f"Invalid FIREBASE_CREDENTIALS_JSON configuration: {exc}",
            )

    if settings.FIREBASE_CREDENTIALS_PATH.strip():
        cred_path = _resolve_credentials_path(settings.FIREBASE_CREDENTIALS_PATH.strip())
        if not cred_path.exists():
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase service account file not found at FIREBASE_CREDENTIALS_PATH.",
            )
        cred = credentials.Certificate(str(cred_path))
        return firebase_admin.initialize_app(cred)

    raise HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail="Firebase service account credentials are not configured.",
    )


def verify_firebase_id_token(id_token: str) -> dict:
    """Verify a Firebase ID token via Admin SDK or Google's official public Firebase certs."""
    settings = get_settings()

    if _has_service_account_credentials():
        ensure_firebase_initialized()
        try:
            return firebase_auth.verify_id_token(id_token, check_revoked=False)
        except firebase_auth.ExpiredIdTokenError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Firebase ID token has expired. Please sign in again.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        except firebase_auth.RevokedIdTokenError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Firebase session has been revoked. Please sign in again.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        except firebase_auth.InvalidIdTokenError:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid Firebase authentication token.",
                headers={"WWW-Authenticate": "Bearer"},
            )
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Token verification failed: {exc}",
                headers={"WWW-Authenticate": "Bearer"},
            )

    project_id = settings.FIREBASE_PROJECT_ID.strip()
    if not project_id or project_id == "your-firebase-project-id":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Firebase is not configured on backend. Set FIREBASE_CREDENTIALS_PATH, FIREBASE_CREDENTIALS_JSON, or FIREBASE_PROJECT_ID in backend/.env.",
        )

    try:
        claims = google_id_token.verify_firebase_token(
            id_token,
            _google_request_adapter,
            audience=project_id,
        )
        if not claims or not claims.get("sub"):
            raise ValueError("Missing subject claim")
        if "uid" not in claims:
            claims["uid"] = claims["sub"]
        return claims
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid or expired Firebase authentication token: {exc}",
            headers={"WWW-Authenticate": "Bearer"},
        )
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Token verification failed: {exc}",
            headers={"WWW-Authenticate": "Bearer"},
        )
