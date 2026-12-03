import json
from functools import lru_cache
from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Application configuration loaded from environment variables and backend/.env."""

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "ResumeAI API"
    ENVIRONMENT: str = "development"
    API_V1_PREFIX: str = "/api/v1"
    CORS_ORIGINS: str = (
        "http://localhost:8080,http://localhost:8081,http://localhost:5173,"
        "http://127.0.0.1:8080,http://127.0.0.1:8081,http://127.0.0.1:5173"
    )

    DATABASE_URL: str = ""
    DIRECT_URL: str = ""

    FIREBASE_PROJECT_ID: str = ""
    FIREBASE_CREDENTIALS_PATH: str = ""
    FIREBASE_CREDENTIALS_JSON: str = ""

    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    GEMINI_FALLBACK_MODELS: str = "gemini-3.5-flash-lite,gemini-3.5-flash,gemini-3.1-flash-lite"
    GEMINI_TIMEOUT_SECONDS: float = 25.0

    # Optional GitHub token for higher API rate limits (public read-only API works without it)
    GITHUB_TOKEN: str = ""
    RATE_LIMIT_ENABLED: bool = True

    # Optional Adzuna Jobs API credentials for geo-specific hiring search (public job boards work without keys)
    ADZUNA_APP_ID: str = ""
    ADZUNA_APP_KEY: str = ""

    # Separate Admin Dashboard Authentication (never shared with Firebase user login)
    ADMIN_JWT_SECRET: str = ""
    ADMIN_JWT_EXPIRE_MINUTES: int = 480
    INITIAL_ADMIN_ID: str = "admin"
    INITIAL_ADMIN_PASSWORD: str = ""

    @property
    def cors_origins_list(self) -> List[str]:
        raw = (self.CORS_ORIGINS or "").strip()
        if not raw:
            return [
                "http://localhost:8080",
                "http://localhost:8081",
                "http://localhost:5173",
                "http://127.0.0.1:8080",
                "http://127.0.0.1:8081",
                "http://127.0.0.1:5173",
            ]
        if raw.startswith("["):
            parsed = json.loads(raw)
            return [str(v).strip() for v in parsed if str(v).strip()]
        return [origin.strip() for origin in raw.split(",") if origin.strip()]


def normalize_postgres_url(raw_url: str) -> tuple[str, dict]:
    """Normalize PostgreSQL URL for SQLAlchemy + psycopg v3 and Supabase poolers."""
    if not raw_url:
        return "", {}

    url = raw_url.strip()
    if url.startswith("postgres://"):
        url = "postgresql+psycopg://" + url[len("postgres://"):]
    elif url.startswith("postgresql://") and not url.startswith("postgresql+psycopg://"):
        url = "postgresql+psycopg://" + url[len("postgresql://"):]

    connect_args: dict = {}
    if "pgbouncer=true" in url or ":6543/" in url:
        # psycopg3 server-side prepared statements are incompatible with PgBouncer transaction mode
        connect_args["prepare_threshold"] = None
        url = (
            url.replace("?pgbouncer=true&", "?")
            .replace("&pgbouncer=true", "")
            .replace("?pgbouncer=true", "")
        )

    return url, connect_args


@lru_cache
def get_settings() -> Settings:
    return Settings()
