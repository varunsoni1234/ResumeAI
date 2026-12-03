from contextlib import asynccontextmanager
import os
import threading
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import api_router
from app.core.config import get_settings
from app.core.database import check_database_health, is_database_configured
from app.core.firebase import ensure_firebase_initialized


def _warmup_services_background() -> None:
    """Warm up Firebase Admin SDK and the PostgreSQL connection pool right after startup."""
    try:
        ensure_firebase_initialized()
    except Exception:
        pass
    try:
        if is_database_configured():
            check_database_health()
    except Exception:
        pass


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if not os.getenv("PYTEST_CURRENT_TEST"):
        threading.Thread(target=_warmup_services_background, daemon=True).start()
    yield


def create_app() -> FastAPI:
    settings = get_settings()

    application = FastAPI(
        title=settings.APP_NAME,
        version="1.0.0",
        description="ResumeAI Python FastAPI Backend with Firebase Auth & Supabase PostgreSQL",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_origin_regex=(settings.CORS_ORIGIN_REGEX.strip() or None),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    application.include_router(api_router, prefix=settings.API_V1_PREFIX)

    @application.get("/", tags=["Root"])
    def root() -> dict:
        return {
            "service": settings.APP_NAME,
            "docs": "/docs",
            "health": f"{settings.API_V1_PREFIX}/health",
        }

    return application


app = create_app()
