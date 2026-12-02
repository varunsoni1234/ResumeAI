from fastapi import APIRouter

from app.core.database import check_database_health

router = APIRouter()


@router.get("/health")
def health_check() -> dict:
    """Service and database readiness probe."""
    db_ok, db_detail = check_database_health()
    return {
        "status": "ok" if db_ok else "degraded",
        "service": "resumeai-api",
        "database": "connected" if db_ok else db_detail,
    }
