"""Initial ResumeAI schema with non-destructive legacy Supabase preservation.

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-02
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision: str = "0001_initial_schema"
down_revision: Union[str, Sequence[str], None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    existing_tables = set(inspector.get_table_names(schema="public"))

    # 1. Users table (decoupled from Supabase auth.users, keyed by firebase_uid)
    if "users" not in existing_tables:
        op.create_table(
            "users",
            sa.Column("id", sa.Uuid(), nullable=False),
            sa.Column("firebase_uid", sa.String(length=128), nullable=True),
            sa.Column("email", sa.String(length=320), nullable=False),
            sa.Column("full_name", sa.String(length=255), nullable=True),
            sa.Column("avatar_url", sa.Text(), nullable=True),
            sa.Column("auth_provider", sa.String(length=64), nullable=True),
            sa.Column("role", sa.String(length=32), nullable=False, server_default="user"),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_users_firebase_uid", "users", ["firebase_uid"], unique=True)
        op.create_index("ix_users_email", "users", ["email"], unique=True)

    # Preserve existing rows from legacy Supabase public.profiles if present
    if "profiles" in existing_tables:
        op.execute(
            sa.text(
                """
                INSERT INTO public.users (id, firebase_uid, email, full_name, avatar_url, auth_provider, role, is_active, created_at, updated_at)
                SELECT
                    p.id,
                    NULL,
                    COALESCE(NULLIF(TRIM(p.email), ''), p.id::text || '@legacy.supabase.local'),
                    p.full_name,
                    p.avatar_url,
                    'legacy_supabase',
                    'user',
                    true,
                    COALESCE(p.created_at, now()),
                    COALESCE(p.updated_at, now())
                FROM public.profiles p
                ON CONFLICT DO NOTHING
                """
            )
        )

    # 2. Resumes table (preserve legacy rows if public.resumes already exists)
    if "resumes" not in existing_tables:
        op.create_table(
            "resumes",
            sa.Column("id", sa.Uuid(), nullable=False),
            sa.Column("user_id", sa.Uuid(), nullable=False),
            sa.Column("title", sa.String(length=255), nullable=False, server_default="Untitled Resume"),
            sa.Column("theme", sa.String(length=64), nullable=False, server_default="classic"),
            sa.Column("data", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
            sa.Column("styling", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
            sa.Column("target_role", sa.String(length=255), nullable=True),
            sa.Column("last_ats_score", sa.Integer(), nullable=True),
            sa.Column("is_public", sa.Boolean(), nullable=False, server_default=sa.text("false")),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], name="fk_resumes_user_id_users", ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_resumes_user_id", "resumes", ["user_id"], unique=False)
    else:
        existing_cols = {col["name"] for col in inspector.get_columns("resumes", schema="public")}
        if "target_role" not in existing_cols:
            op.add_column("resumes", sa.Column("target_role", sa.String(length=255), nullable=True))
        if "last_ats_score" not in existing_cols:
            op.add_column("resumes", sa.Column("last_ats_score", sa.Integer(), nullable=True))

        # Ensure every legacy resume owner exists in public.users before re-targeting FK
        op.execute(
            sa.text(
                """
                INSERT INTO public.users (id, firebase_uid, email, auth_provider, role, is_active)
                SELECT DISTINCT r.user_id, NULL, r.user_id::text || '@legacy.supabase.local', 'legacy_supabase', 'user', true
                FROM public.resumes r
                WHERE NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = r.user_id)
                ON CONFLICT DO NOTHING
                """
            )
        )

        # Drop any legacy FK pointing to auth.users and link to public.users
        for fk in inspector.get_foreign_keys("resumes", schema="public"):
            if fk.get("referred_schema") == "auth" or fk.get("referred_table") != "users":
                if fk.get("name"):
                    op.drop_constraint(fk["name"], "resumes", schema="public", type_="foreignkey")

        current_fks = {
            fk.get("name") for fk in sa.inspect(bind).get_foreign_keys("resumes", schema="public")
        }
        if "fk_resumes_user_id_users" not in current_fks:
            op.create_foreign_key(
                "fk_resumes_user_id_users",
                "resumes",
                "users",
                ["user_id"],
                ["id"],
                ondelete="CASCADE",
            )

    # 3. ATS Evaluations table (Phase 2 ML/NLP ready)
    if "ats_evaluations" not in existing_tables:
        op.create_table(
            "ats_evaluations",
            sa.Column("id", sa.Uuid(), nullable=False),
            sa.Column("resume_id", sa.Uuid(), nullable=False),
            sa.Column("user_id", sa.Uuid(), nullable=False),
            sa.Column("target_role", sa.String(length=255), nullable=True),
            sa.Column("job_description", sa.Text(), nullable=True),
            sa.Column("overall_score", sa.Integer(), nullable=False),
            sa.Column("breakdown", postgresql.JSONB(astext_type=sa.Text()), nullable=False, server_default=sa.text("'{}'::jsonb")),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.ForeignKeyConstraint(["resume_id"], ["resumes.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_ats_evaluations_resume_id", "ats_evaluations", ["resume_id"], unique=False)
        op.create_index("ix_ats_evaluations_user_id", "ats_evaluations", ["user_id"], unique=False)

    # 4. Contact Submissions table (preserve existing rows if present)
    if "contact_submissions" not in existing_tables:
        op.create_table(
            "contact_submissions",
            sa.Column("id", sa.Uuid(), nullable=False),
            sa.Column("user_id", sa.Uuid(), nullable=True),
            sa.Column("name", sa.String(length=255), nullable=False),
            sa.Column("email", sa.String(length=320), nullable=False),
            sa.Column("subject", sa.String(length=255), nullable=False),
            sa.Column("message", sa.Text(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="SET NULL"),
            sa.PrimaryKeyConstraint("id"),
        )
        op.create_index("ix_contact_submissions_user_id", "contact_submissions", ["user_id"], unique=False)
    else:
        contact_cols = {col["name"] for col in inspector.get_columns("contact_submissions", schema="public")}
        if "user_id" not in contact_cols:
            op.add_column("contact_submissions", sa.Column("user_id", sa.Uuid(), nullable=True))
            op.create_foreign_key(
                "fk_contact_submissions_user_id_users",
                "contact_submissions",
                "users",
                ["user_id"],
                ["id"],
                ondelete="SET NULL",
            )


def downgrade() -> None:
    op.drop_table("ats_evaluations")
    op.drop_table("contact_submissions")
    op.drop_table("resumes")
    op.drop_table("users")
