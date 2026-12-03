import uuid
from datetime import datetime, timezone
from sqlalchemy import JSON, DateTime, ForeignKey, String, Text, Uuid, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

JSONType = JSON().with_variant(JSONB, "postgresql")


class CandidateProfile(Base):
    """Centralized validated candidate profile owned by a single authenticated user."""

    __tablename__ = "candidate_profiles"

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid,
        ForeignKey("users.id", ondelete="CASCADE"),
        unique=True,
        index=True,
        nullable=False,
    )

    full_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    headline: Mapped[str | None] = mapped_column(String(255), nullable=True)
    email: Mapped[str | None] = mapped_column(String(320), nullable=True)
    phone: Mapped[str | None] = mapped_column(String(64), nullable=True)
    location: Mapped[str | None] = mapped_column(String(255), nullable=True)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)

    skills: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    experience: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    education: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    projects: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    certifications: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    achievements: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    languages: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)
    links: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)

    field_sources: Mapped[dict] = mapped_column(JSONType, nullable=False, default=dict)
    extraction_sources: Mapped[list] = mapped_column(JSONType, nullable=False, default=list)

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        server_default=func.now(),
    )

    user = relationship("User")
