from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
import uuid
from pydantic import BaseModel, Field, model_validator


class AtsWeightsConfig(BaseModel):
    """Configurable weighted scoring distribution (normalized to sum to 100)."""

    keyword_matching: int = Field(default=20, ge=1, le=60)
    jd_relevance: int = Field(default=20, ge=1, le=60)
    skills: int = Field(default=15, ge=1, le=60)
    experience: int = Field(default=20, ge=1, le=60)
    education: int = Field(default=10, ge=1, le=60)
    structure_readability: int = Field(default=15, ge=1, le=60)

    @model_validator(mode="after")
    def _validate_positive_total(self) -> "AtsWeightsConfig":
        total = (
            self.keyword_matching
            + self.jd_relevance
            + self.skills
            + self.experience
            + self.education
            + self.structure_readability
        )
        if total <= 0:
            raise ValueError("Scoring weights must sum to a positive number.")
        return self

    def normalized_dict(self) -> dict[str, int]:
        raw = {
            "keyword_matching": self.keyword_matching,
            "jd_relevance": self.jd_relevance,
            "skills": self.skills,
            "experience": self.experience,
            "education": self.education,
            "structure_readability": self.structure_readability,
        }
        total = sum(raw.values())
        if total == 100:
            return raw
        scaled = {k: max(1, round(v * 100 / total)) for k, v in raw.items()}
        diff = 100 - sum(scaled.values())
        if diff != 0:
            largest_key = max(scaled, key=lambda k: scaled[k])
            scaled[largest_key] = max(1, scaled[largest_key] + diff)
        return scaled


class AtsEvaluateRequest(BaseModel):
    resume_id: uuid.UUID | None = None
    resume_data: dict[str, Any] = Field(default_factory=dict)
    target_role: str | None = Field(default=None, max_length=255)
    job_description: str | None = Field(default=None, max_length=20000)
    weights: AtsWeightsConfig | None = None
    save_history: bool = True


class AtsCategoryScore(BaseModel):
    key: str
    label: str
    score: int
    max_score: int
    percentage: float
    explanation: str
    tips: list[str] = Field(default_factory=list)


class AtsRecommendation(BaseModel):
    category: str
    priority: Literal["high", "medium", "low"]
    title: str
    detail: str


class AtsEvaluateResponse(BaseModel):
    evaluation_id: uuid.UUID | None = None
    overall_score: int = Field(..., ge=0, le=100)
    general_quality_score: int = Field(default=0, ge=0, le=100)
    parsing_compatibility_score: int = Field(default=0, ge=0, le=100)
    job_match_score: int | None = Field(default=None, ge=0, le=100)
    readiness_band: Literal["Excellent", "Strong", "Moderate", "Needs Work"]
    mode: Literal["jd_matched", "role_baseline"]
    target_role_used: str
    tfidf_cosine_similarity: float
    semantic_embedding_similarity: float = 0.0
    categories: list[AtsCategoryScore]
    matched_keywords: list[str] = Field(default_factory=list)
    missing_keywords: list[str] = Field(default_factory=list)
    required_skills_matched: list[str] = Field(default_factory=list)
    required_skills_missing: list[str] = Field(default_factory=list)
    preferred_skills_matched: list[str] = Field(default_factory=list)
    preferred_skills_missing: list[str] = Field(default_factory=list)
    stuffed_keywords: list[str] = Field(default_factory=list)
    formatting_issues: list[str] = Field(default_factory=list)
    extracted_entities: dict[str, list[str]] = Field(default_factory=dict)
    jd_analysis: dict[str, Any] = Field(default_factory=dict)
    ml_assessment: dict[str, Any] = Field(default_factory=dict)
    warnings: list[str] = Field(default_factory=list)
    recommendations: list[AtsRecommendation] = Field(default_factory=list)
    stats: dict[str, Any] = Field(default_factory=dict)
    weights_used: dict[str, int] = Field(default_factory=dict)
    methodology_note: str
    created_at: datetime | None = None


class AtsParseResumeResponse(BaseModel):
    filename: str
    file_type: Literal["pdf", "docx"]
    page_count: int
    word_count: int
    parsing_compatibility_score: int = Field(..., ge=0, le=100)
    detected_sections: list[str] = Field(default_factory=list)
    formatting_issues: list[str] = Field(default_factory=list)
    parsed_resume: dict[str, Any] = Field(default_factory=dict)
    raw_text_preview: str = ""
    ats_evaluation: AtsEvaluateResponse | None = None


class AtsHistoryItem(BaseModel):
    id: uuid.UUID
    resume_id: uuid.UUID | None = None
    target_role: str | None = None
    overall_score: int
    mode: str
    tfidf_cosine_similarity: float | None = None
    matched_count: int = 0
    missing_count: int = 0
    created_at: datetime
