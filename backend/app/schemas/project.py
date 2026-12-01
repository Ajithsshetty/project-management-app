from datetime import datetime
from pydantic import BaseModel, ConfigDict, EmailStr, Field


class ProjectMemberSummary(BaseModel):
    id: int
    full_name: str
    email: EmailStr

    model_config = ConfigDict(from_attributes=True)


class ProjectCreateRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=150)
    description: str | None = Field(default=None, max_length=2000)


class ProjectUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=150)
    description: str | None = Field(default=None, max_length=2000)


class AddProjectMemberRequest(BaseModel):
    user_id: int | None = None
    email: EmailStr | None = None


class ProjectResponse(BaseModel):
    id: int
    title: str
    description: str | None
    owner_id: int
    created_at: datetime
    updated_at: datetime
    members: list[ProjectMemberSummary] = []

    model_config = ConfigDict(from_attributes=True)


class ProjectListResponse(BaseModel):
    items: list[ProjectResponse]
    total: int