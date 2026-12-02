import uuid
from datetime import datetime
from typing import Any
from pydantic import BaseModel, ConfigDict, Field


class ResumeCreate(BaseModel):
    title: str = Field(default="Untitled Resume", min_length=1, max_length=255)
    theme: str = Field(default="classic", min_length=1, max_length=64)
    data: dict[str, Any] = Field(default_factory=dict)
    styling: dict[str, Any] = Field(default_factory=dict)
    target_role: str | None = Field(default=None, max_length=255)
    last_ats_score: int | None = Field(default=None, ge=0, le=100)
    is_public: bool = False


class ResumeUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    theme: str | None = Field(default=None, min_length=1, max_length=64)
    data: dict[str, Any] | None = None
    styling: dict[str, Any] | None = None
    target_role: str | None = Field(default=None, max_length=255)
    last_ats_score: int | None = Field(default=None, ge=0, le=100)
    is_public: bool | None = None


class ResumeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    title: str
    theme: str
    data: dict[str, Any]
    styling: dict[str, Any]
    target_role: str | None = None
    last_ats_score: int | None = None
    is_public: bool
    created_at: datetime
    updated_at: datetime
