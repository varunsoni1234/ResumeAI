from __future__ import annotations

from datetime import datetime
from typing import Literal
import uuid
from pydantic import BaseModel, ConfigDict, Field


class AdminLoginRequest(BaseModel):
    login_id: str = Field(..., min_length=2, max_length=64)
    password: str = Field(..., min_length=1, max_length=128)


class AdminProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    login_id: str
    display_name: str
    role: str
    is_active: bool
    must_change_password: bool
    last_login_at: datetime | None = None
    created_at: datetime


class AdminLoginResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    expires_in: int
    admin: AdminProfileOut


class AdminChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=8, max_length=128)


class AdminUserItem(BaseModel):
    id: uuid.UUID
    email: str
    full_name: str | None = None
    auth_provider: str | None = None
    role: str
    app_theme: str
    is_active: bool
    resume_count: int = 0
    ats_count: int = 0
    created_at: datetime


class AdminUsersPage(BaseModel):
    items: list[AdminUserItem]
    total: int
    page: int
    page_size: int
    total_pages: int


class AdminUserStatusUpdate(BaseModel):
    is_active: bool


class AdminResumeItem(BaseModel):
    id: uuid.UUID
    title: str
    theme: str
    target_role: str | None = None
    last_ats_score: int | None = None
    owner_id: uuid.UUID
    owner_email: str
    owner_name: str | None = None
    created_at: datetime
    updated_at: datetime


class AdminResumesPage(BaseModel):
    items: list[AdminResumeItem]
    total: int
    page: int
    page_size: int
    total_pages: int


class AdminAtsActivityItem(BaseModel):
    id: uuid.UUID
    target_role: str | None = None
    overall_score: int
    mode: str
    tfidf_cosine_similarity: float | None = None
    user_email: str
    resume_title: str | None = None
    created_at: datetime


class AdminAtsActivityPage(BaseModel):
    items: list[AdminAtsActivityItem]
    total: int
    page: int
    page_size: int
    total_pages: int
    score_bands: dict[str, int] = Field(default_factory=dict)


class AdminContactItem(BaseModel):
    id: uuid.UUID
    name: str
    email: str
    subject: str
    message: str
    created_at: datetime


class AdminContactsPage(BaseModel):
    items: list[AdminContactItem]
    total: int
    page: int
    page_size: int
    total_pages: int


class TemplateStat(BaseModel):
    theme: str
    count: int


class ModeStat(BaseModel):
    mode: str
    count: int


class AdminOverviewResponse(BaseModel):
    total_users: int
    active_users: int
    suspended_users: int
    total_resumes: int
    total_ats_evaluations: int
    average_ats_score: float | None = None
    total_contacts: int
    template_distribution: list[TemplateStat] = Field(default_factory=list)
    ats_mode_distribution: list[ModeStat] = Field(default_factory=list)
    recent_signups: list[AdminUserItem] = Field(default_factory=list)
    recent_ats: list[AdminAtsActivityItem] = Field(default_factory=list)
