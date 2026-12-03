"""Make ats_evaluations.resume_id nullable with ON DELETE SET NULL

Revision ID: 0003_nullable_ats_resume_id
Revises: 0002_user_app_theme
Create Date: 2026-12-03
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0003_nullable_ats_resume_id"
down_revision: Union[str, Sequence[str], None] = "0002_user_app_theme"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.drop_constraint("ats_evaluations_resume_id_fkey", "ats_evaluations", type_="foreignkey")
    op.alter_column("ats_evaluations", "resume_id", existing_type=sa.Uuid(), nullable=True)
    op.create_foreign_key(
        "ats_evaluations_resume_id_fkey",
        "ats_evaluations",
        "resumes",
        ["resume_id"],
        ["id"],
        ondelete="SET NULL",
    )


def downgrade() -> None:
    op.execute("DELETE FROM ats_evaluations WHERE resume_id IS NULL")
    op.drop_constraint("ats_evaluations_resume_id_fkey", "ats_evaluations", type_="foreignkey")
    op.alter_column("ats_evaluations", "resume_id", existing_type=sa.Uuid(), nullable=False)
    op.create_foreign_key(
        "ats_evaluations_resume_id_fkey",
        "ats_evaluations",
        "resumes",
        ["resume_id"],
        ["id"],
        ondelete="CASCADE",
    )
