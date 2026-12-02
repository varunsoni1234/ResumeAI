import uuid
from datetime import datetime
from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    firebase_uid: str | None = None
    email: EmailStr
    full_name: str | None = None
    avatar_url: str | None = None
    auth_provider: str | None = None
    role: str
    is_active: bool
    created_at: datetime
    updated_at: datetime
    resume_count: int | None = None


class UserProfileUpdate(BaseModel):
    full_name: str | None = Field(default=None, max_length=255)
    avatar_url: str | None = Field(default=None, max_length=2048)
