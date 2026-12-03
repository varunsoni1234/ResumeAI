"""Create candidate_profiles table for centralized validated candidate data

Revision ID: 0005_candidate_profiles
Revises: 0004_admin_accounts
Create Date: 2026-12-03
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0005_candidate_profiles"
down_revision: Union[str, Sequence[str], None] = "0004_admin_accounts"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

JSONType = sa.JSON().with_variant(postgresql.JSONB(astext_type=sa.Text()), "postgresql")


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names(schema="public"))

    if "candidate_profiles" not in existing_tables:
        op.create_table(
            "candidate_profiles",
            sa.Column("id", sa.Uuid(), nullable=False),
            sa.Column("user_id", sa.Uuid(), nullable=False),
            sa.Column("full_name", sa.String(length=255), nullable=True),
            sa.Column("headline", sa.String(length=255), nullable=True),
            sa.Column("email", sa.String(length=320), nullable=True),
            sa.Column("phone", sa.String(length=64), nullable=True),
            sa.Column("location", sa.String(length=255), nullable=True),
            sa.Column("summary", sa.Text(), nullable=True),
            sa.Column("skills", JSONType, nullable=False, server_default=sa.text("'[]'")),
            sa.Column("experience", JSONType, nullable=False, server_default=sa.text("'[]'")),
            sa.Column("education", JSONType, nullable=False, server_default=sa.text("'[]'")),
            sa.Column("projects", JSONType, nullable=False, server_default=sa.text("'[]'")),
            sa.Column("certifications", JSONType, nullable=False, server_default=sa.text("'[]'")),
            sa.Column("achievements", JSONType, nullable=False, server_default=sa.text("'[]'")),
            sa.Column("languages", JSONType, nullable=False, server_default=sa.text("'[]'")),
            sa.Column("links", JSONType, nullable=False, server_default=sa.text("'{}'")),
            sa.Column("field_sources", JSONType, nullable=False, server_default=sa.text("'{}'")),
            sa.Column("extraction_sources", JSONType, nullable=False, server_default=sa.text("'[]'")),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("user_id", name="uq_candidate_profiles_user_id"),
        )
        op.create_index("ix_candidate_profiles_user_id", "candidate_profiles", ["user_id"], unique=True)


def downgrade() -> None:
    op.drop_index("ix_candidate_profiles_user_id", table_name="candidate_profiles")
    op.drop_table("candidate_profiles")
