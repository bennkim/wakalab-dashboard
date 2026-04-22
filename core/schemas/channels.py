"""Channel 설정 모델."""

from typing import Optional
from uuid import UUID
from datetime import datetime
from pydantic import BaseModel, Field, ConfigDict, HttpUrl


class Channel(BaseModel):
    """채널 설정 엔티티."""

    model_config = ConfigDict(from_attributes=True)

    id: Optional[UUID] = None
    brand_id: Optional[UUID] = Field(None, description="브랜드 ID")
    platform: str = Field(..., description="플랫폼 (youtube, tiktok, instagram 등)")
    channel_url: Optional[str] = Field(None, description="채널 URL")
    channel_name: Optional[str] = Field(None, description="채널명")
    follower_count: Optional[int] = Field(None, description="팔로워 수")
    is_tracked: bool = Field(default=False, description="추적 여부")
    organization_id: Optional[UUID] = Field(None, description="조직 ID")
    created_at: Optional[datetime] = None


class ChannelCreate(BaseModel):
    """채널 생성 요청."""

    brand_id: Optional[UUID] = Field(None, description="브랜드 ID")
    platform: str = Field(..., description="플랫폼")
    channel_url: Optional[str] = Field(None, description="채널 URL")
    channel_name: Optional[str] = Field(None, description="채널명")
    follower_count: Optional[int] = Field(None, description="팔로워 수")
    is_tracked: bool = Field(default=False, description="추적 여부")
    organization_id: Optional[UUID] = Field(None, description="조직 ID")


class ChannelUpdate(BaseModel):
    """채널 업데이트 요청."""

    brand_id: Optional[UUID] = Field(None, description="브랜드 ID")
    platform: Optional[str] = Field(None, description="플랫폼")
    channel_url: Optional[str] = Field(None, description="채널 URL")
    channel_name: Optional[str] = Field(None, description="채널명")
    follower_count: Optional[int] = Field(None, description="팔로워 수")
    is_tracked: Optional[bool] = Field(None, description="추적 여부")


__all__ = ["Channel", "ChannelCreate", "ChannelUpdate"]