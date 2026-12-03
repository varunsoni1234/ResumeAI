from __future__ import annotations

from datetime import datetime
from typing import Any
import uuid
from pydantic import BaseModel, Field


class CandidateExperienceItem(BaseModel):
    company: str = ""
    role: str = ""
    period: str = ""
    desc: str = ""
    source: str = "user"


class CandidateEducationItem(BaseModel):
    school: str = ""
    degree: str = ""
    year: str = ""
    source: str = "user"


class CandidateProjectItem(BaseModel):
    name: str = ""
    tech: str = ""
    desc: str = ""
    url: str = ""
    source: str = "user"


class CandidateCertificationItem(BaseModel):
    name: str = ""
    issuer: str = ""
    year: str = ""
    source: str = "user"


class CandidateAchievementItem(BaseModel):
    title: str = ""
    issuer: str = ""
    year: str = ""
    desc: str = ""
    source: str = "user"


class CandidateLanguageItem(BaseModel):
    language: str = ""
    proficiency: str = ""
    source: str = "user"


class CandidateLinks(BaseModel):
    linkedin: str = ""
    github: str = ""
    portfolio: str = ""
    website: str = ""


class MissingFieldPrompt(BaseModel):
    field: str
    label: str
    reason: str
    required_for_ats: bool = True


class CandidateProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, max_length=255)
    headline: str | None = Field(default=None, max_length=255)
    email: str | None = Field(default=None, max_length=320)
    phone: str | None = Field(default=None, max_length=64)
    location: str | None = Field(default=None, max_length=255)
    summary: str | None = Field(default=None, max_length=5000)
    skills: list[str] | None = None
    experience: list[CandidateExperienceItem] | None = None
    education: list[CandidateEducationItem] | None = None
    projects: list[CandidateProjectItem] | None = None
    certifications: list[CandidateCertificationItem] | None = None
    achievements: list[CandidateAchievementItem] | None = None
    languages: list[CandidateLanguageItem] | None = None
    links: CandidateLinks | None = None
    field_sources: dict[str, str] | None = None


class CandidateProfileExtractRequest(BaseModel):
    github: str | None = Field(default=None, max_length=500)
    linkedin: str | None = Field(default=None, max_length=500)
    portfolio: str | None = Field(default=None, max_length=500)
    website: str | None = Field(default=None, max_length=500)
    pasted_text: str | None = Field(default=None, max_length=15000)
    use_ai_refinement: bool = True
    overwrite_existing: bool = False


class CandidateProfileOut(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    full_name: str | None = None
    headline: str | None = None
    email: str | None = None
    phone: str | None = None
    location: str | None = None
    summary: str | None = None
    skills: list[str] = Field(default_factory=list)
    experience: list[CandidateExperienceItem] = Field(default_factory=list)
    education: list[CandidateEducationItem] = Field(default_factory=list)
    projects: list[CandidateProjectItem] = Field(default_factory=list)
    certifications: list[CandidateCertificationItem] = Field(default_factory=list)
    achievements: list[CandidateAchievementItem] = Field(default_factory=list)
    languages: list[CandidateLanguageItem] = Field(default_factory=list)
    links: CandidateLinks = Field(default_factory=CandidateLinks)
    field_sources: dict[str, str] = Field(default_factory=dict)
    extraction_sources: list[dict[str, Any]] = Field(default_factory=list)
    missing_fields: list[MissingFieldPrompt] = Field(default_factory=list)
    warnings: list[str] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime
