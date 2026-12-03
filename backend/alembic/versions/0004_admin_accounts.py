"""Create dedicated admin_accounts table

Revision ID: 0004_admin_accounts
Revises: 0003_nullable_ats_resume_id
Create Date: 2026-12-03
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0004_admin_accounts"
down_revision: Union[str, Sequence[str], None] = "0003_nullable_ats_resume_id"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "admin_accounts",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("login_id", sa.String(length=64), nullable=False),
        sa.Column("display_name", sa.String(length=120), nullable=False, server_default="Platform Administrator"),
        sa.Column("password_hash", sa.String(length=255), nullable=False),
        sa.Column("role", sa.String(length=32), nullable=False, server_default="admin"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("must_change_password", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("last_login_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("login_id", name="uq_admin_accounts_login_id"),
    )
    op.create_index("ix_admin_accounts_login_id", "admin_accounts", ["login_id"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_admin_accounts_login_id", table_name="admin_accounts")
    op.drop_table("admin_accounts")
