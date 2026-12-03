from typing import Any, Literal
from pydantic import BaseModel, Field


class AiResponseMeta(BaseModel):
    """Metadata attached to all AI responses indicating provider vs. deterministic fallback."""

    source: Literal["gemini", "fallback"]
    model_used: str | None = None
    fallback_reason: str | None = None
    warnings: list[str] = Field(default_factory=list)


class AiStatusResponse(BaseModel):
    gemini_configured: bool
    primary_model: str
    fallback_models: list[str]


class EnhanceBulletRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=4000)
    role: str | None = Field(default=None, max_length=200)
    target_role: str | None = Field(default=None, max_length=200)
    job_description: str | None = Field(default=None, max_length=8000)
    context_type: Literal["experience", "project"] = "experience"


class EnhanceBulletResponse(AiResponseMeta):
    enhanced_text: str
    improvements_made: list[str] = Field(default_factory=list)


class GenerateSummaryRequest(BaseModel):
    target_role: str = Field(..., min_length=1, max_length=200)
    skills: str = Field(default="", max_length=3000)
    experience_highlights: list[str] = Field(default_factory=list)
    years_experience: int = Field(default=3, ge=0, le=50)
    job_description: str | None = Field(default=None, max_length=8000)


class GenerateSummaryResponse(AiResponseMeta):
    options: list[str]


class AnalyzeJdRequest(BaseModel):
    job_description: str = Field(..., min_length=20, max_length=15000)
    target_role: str | None = Field(default=None, max_length=200)


class AnalyzeJdResponse(AiResponseMeta):
    target_role: str
    seniority_level: str
    required_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)
    core_responsibilities: list[str] = Field(default_factory=list)
    key_themes: list[str] = Field(default_factory=list)
    tailoring_tips: list[str] = Field(default_factory=list)


class ImprovementSuggestion(BaseModel):
    section: str
    priority: Literal["high", "medium", "low"]
    issue: str
    suggestion: str
    example_rewrite: str | None = None


class ImproveResumeRequest(BaseModel):
    resume_data: dict[str, Any] = Field(default_factory=dict)
    target_role: str | None = Field(default=None, max_length=200)
    job_description: str | None = Field(default=None, max_length=15000)


class ImproveResumeResponse(AiResponseMeta):
    overall_assessment: str
    suggestions: list[ImprovementSuggestion] = Field(default_factory=list)
    priority_keywords: list[str] = Field(default_factory=list)


class ExperienceRewrite(BaseModel):
    index: int
    role: str = ""
    company: str = ""
    rewritten_desc: str


class ProjectRewrite(BaseModel):
    index: int
    name: str = ""
    rewritten_desc: str


class RewriteResumeRequest(BaseModel):
    resume_data: dict[str, Any] = Field(default_factory=dict)
    target_role: str | None = Field(default=None, max_length=200)
    job_description: str | None = Field(default=None, max_length=15000)


class RewriteResumeResponse(AiResponseMeta):
    summary: str
    skills: str
    experience_rewrites: list[ExperienceRewrite] = Field(default_factory=list)
    project_rewrites: list[ProjectRewrite] = Field(default_factory=list)
    notes: list[str] = Field(default_factory=list)
