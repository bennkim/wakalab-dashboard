"""Brand 엔티티 모델."""

from typing import Optional, List
from uuid import UUID
from datetime import datetime
from pydantic import BaseModel, Field, ConfigDict


class Brand(BaseModel):
    """브랜드 엔티티."""

    model_config = ConfigDict(from_attributes=True)

    id: Optional[UUID] = None
    name: str = Field(..., description="브랜드명")
    aliases: List[str] = Field(default_factory=list, description="브랜드 별칭")
    category_id: Optional[str] = Field(None, description="카테고리 ID")
    organization_id: Optional[UUID] = Field(None, description="조직 ID")
    created_at: Optional[datetime] = None


class BrandCreate(BaseModel):
    """브랜드 생성 요청."""

    name: str = Field(..., description="브랜드명")
    aliases: List[str] = Field(default_factory=list, description="브랜드 별칭")
    category_id: Optional[str] = Field(None, description="카테고리 ID")
    organization_id: Optional[UUID] = Field(None, description="조직 ID")


class BrandUpdate(BaseModel):
    """브랜드 업데이트 요청."""

    name: Optional[str] = Field(None, description="브랜드명")
    aliases: Optional[List[str]] = Field(None, description="브랜드 별칭")
    category_id: Optional[str] = Field(None, description="카테고리 ID")


__all__ = ["Brand", "BrandCreate", "BrandUpdate"]