from logging.config import fileConfig
from alembic import context
from sqlalchemy import engine_from_config, pool

from app.core.config import get_settings, normalize_postgres_url
from app.core.database import Base
from app import models  # noqa: F401  Ensure all models register with Base.metadata

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def _get_migration_url() -> tuple[str, dict]:
    settings = get_settings()
    raw = settings.DIRECT_URL.strip() or settings.DATABASE_URL.strip()
    if not raw or "REPLACE_WITH_PASSWORD" in raw or "[YOUR-PASSWORD]" in raw:
        raise RuntimeError(
            "Configure DATABASE_URL (or DIRECT_URL) in backend/.env before running Alembic migrations."
        )
    return normalize_postgres_url(raw)


def run_migrations_offline() -> None:
    url, _ = _get_migration_url()
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )

    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    url, connect_args = _get_migration_url()
    section = config.get_section(config.config_ini_section, {})
    section["sqlalchemy.url"] = url

    connectable = engine_from_config(
        section,
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
        connect_args=connect_args,
    )

    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)

        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
