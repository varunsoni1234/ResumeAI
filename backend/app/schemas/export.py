from __future__ import annotations

from typing import Any
from pydantic import BaseModel, Field


class ResumeExportRequest(BaseModel):
    title: str = Field(default="My ATS Resume", min_length=1, max_length=255)
    theme: str = Field(default="classic", min_length=1, max_length=64)
    data: dict[str, Any] = Field(default_factory=dict)
    styling: dict[str, Any] = Field(default_factory=dict)
