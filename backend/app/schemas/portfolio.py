from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field


class PortfolioExtractRequest(BaseModel):
    github: str | None = Field(default=None, max_length=500)
    linkedin: str | None = Field(default=None, max_length=500)
    portfolio: str | None = Field(default=None, max_length=500)
    website: str | None = Field(default=None, max_length=500)
    pasted_text: str | None = Field(default=None, max_length=15000)
    use_ai_refinement: bool = True


class ExtractedSourceStatus(BaseModel):
    url: str
    platform: Literal["github", "linkedin", "portfolio", "website", "pasted_text"]
    status: Literal["extracted", "partial", "inaccessible", "permitted_only"]
    message: str
    items_found: int = 0


class ExtractedExperienceItem(BaseModel):
    company: str = ""
    role: str = ""
    period: str = ""
    desc: str = ""


class ExtractedProjectItem(BaseModel):
    name: str = ""
    tech: str = ""
    desc: str = ""


class ExtractedEducationItem(BaseModel):
    school: str = ""
    degree: str = ""
    year: str = ""


class ExtractedResumeDraft(BaseModel):
    name: str | None = None
    email: str | None = None
    location: str | None = None
    summary: str | None = None
    skills: list[str] = Field(default_factory=list)
    experience: list[ExtractedExperienceItem] = Field(default_factory=list)
    projects: list[ExtractedProjectItem] = Field(default_factory=list)
    education: list[ExtractedEducationItem] = Field(default_factory=list)
    discovered_links: dict[str, str] = Field(default_factory=dict)


class PortfolioExtractResponse(BaseModel):
    sources: list[ExtractedSourceStatus] = Field(default_factory=list)
    extracted: ExtractedResumeDraft
    ai_refined: bool = False
    warnings: list[str] = Field(default_factory=list)
