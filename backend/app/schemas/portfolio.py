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
    url: str = ""
    stars: int = 0
    languages: list[str] = Field(default_factory=list)
    readme_summary: str = ""


class ExtractedEducationItem(BaseModel):
    school: str = ""
    degree: str = ""
    year: str = ""


class GitHubContributionSummary(BaseModel):
    username: str = ""
    public_repos: int = 0
    followers: int = 0
    recent_public_events: int = 0
    push_events: int = 0
    pr_events: int = 0
    top_languages: dict[str, int] = Field(default_factory=dict)
    rate_limit_remaining: int | None = None


class ExtractedResumeDraft(BaseModel):
    name: str | None = None
    username: str | None = None
    headline: str | None = None
    email: str | None = None
    location: str | None = None
    summary: str | None = None
    skills: list[str] = Field(default_factory=list)
    experience: list[ExtractedExperienceItem] = Field(default_factory=list)
    projects: list[ExtractedProjectItem] = Field(default_factory=list)
    education: list[ExtractedEducationItem] = Field(default_factory=list)
    achievements: list[dict[str, str]] = Field(default_factory=list)
    discovered_links: dict[str, str] = Field(default_factory=dict)
    github_stats: GitHubContributionSummary | None = None
    missing_fields: list[str] = Field(default_factory=list)


class PortfolioExtractResponse(BaseModel):
    sources: list[ExtractedSourceStatus] = Field(default_factory=list)
    extracted: ExtractedResumeDraft
    ai_refined: bool = False
    warnings: list[str] = Field(default_factory=list)
    errors: list[str] = Field(default_factory=list)
    duplicates_removed: int = 0
