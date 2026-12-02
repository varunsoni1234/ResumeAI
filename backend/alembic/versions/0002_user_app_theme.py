"""Add app_theme column to users table for cross-device theme persistence.

Revision ID: 0002_user_app_theme
Revises: 0001_initial_schema
Create Date: 2026-12-02
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0002_user_app_theme"
down_revision: Union[str, Sequence[str], None] = "0001_initial_schema"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    cols = {col["name"] for col in inspector.get_columns("users", schema="public")}
    if "app_theme" not in cols:
        op.add_column(
            "users",
            sa.Column(
                "app_theme",
                sa.String(length=48),
                nullable=False,
                server_default="light",
            ),
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    cols = {col["name"] for col in inspector.get_columns("users", schema="public")}
    if "app_theme" in cols:
        op.drop_column("users", "app_theme")
