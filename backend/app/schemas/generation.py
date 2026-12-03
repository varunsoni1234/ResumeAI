from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field

from app.schemas.ats import AtsEvaluateResponse
from app.schemas.portfolio import ExtractedSourceStatus


class ResumeGenerateRequest(BaseModel):
    target_role: str = Field(..., min_length=2, max_length=200)
    job_description: str | None = Field(default=None, max_length=20000)
    resume_data: dict[str, Any] = Field(default_factory=dict)
    github: str | None = Field(default=None, max_length=500)
    linkedin: str | None = Field(default=None, max_length=500)
    portfolio: str | None = Field(default=None, max_length=500)
    website: str | None = Field(default=None, max_length=500)
    pasted_text: str | None = Field(default=None, max_length=15000)
    resume_type: Literal["job_specific", "fresher", "experienced", "internship", "general"] = "job_specific"
    tone: Literal["technical", "executive", "fresher", "academic"] = "technical"
    include_portfolio_extraction: bool = True
    run_ats_check: bool = True


class ResumeGenerateResponse(BaseModel):
    generated_resume: dict[str, Any]
    headline: str = ""
    recommended_theme: str
    tailoring_highlights: list[str] = Field(default_factory=list)
    extraction_sources: list[ExtractedSourceStatus] = Field(default_factory=list)
    ats_evaluation: AtsEvaluateResponse | None = None
    field_provenance: dict[str, str] = Field(default_factory=dict)
    missing_info_prompts: list[str] = Field(default_factory=list)
    source: Literal["gemini", "fallback"]
    model_used: str | None = None
    warnings: list[str] = Field(default_factory=list)
