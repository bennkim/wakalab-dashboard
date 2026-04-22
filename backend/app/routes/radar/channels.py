"""Radar — 채널 CRUD."""

from __future__ import annotations

import logging

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from supabase import create_client

from app.auth import get_current_user
from app.config import SUPABASE_URL, SUPABASE_SERVICE_KEY
from app.instagram import InstagramLooter
from app.youtube import YouTubeLooter
from app.tiktok import TikTokLooter

logger = logging.getLogger(__name__)

router = APIRouter()

ig_looter = InstagramLooter()
yt_looter = YouTubeLooter()
tt_looter = TikTokLooter()


def get_supabase():
    return create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)


# ─── Request / Response Models ───


class ChannelCreate(BaseModel):
    ig_username: str
    category: str = "beauty"
    platform: str = "instagram"  # 'instagram' | 'youtube' | 'tiktok'


class ChannelResponse(BaseModel):
    id: str
    ig_username: str
    ig_user_id: str | None = None
    display_name: str | None = None
    profile_pic_url: str | None = None
    follower_count: int | None = None
    category: str | None = None
    platform: str = "instagram"
    avg_views_30d: float = 0
    is_active: bool = True
    last_error: str | None = None
    last_error_at: str | None = None


# ─── Channel Management ───


PLATFORM_RESOLVERS = {
    "instagram": "_resolve_instagram_channel",
    "youtube": "_resolve_youtube_channel",
    "tiktok": "_resolve_tiktok_channel",
}


@router.post("/channels", response_model=ChannelResponse)
async def add_channel(body: ChannelCreate, user: dict = Depends(get_current_user)):
    sb = get_supabase()
    username = body.ig_username.lower().strip().lstrip("@")

    if body.platform == "youtube":
        info = await _resolve_youtube_channel(username)
    elif body.platform == "tiktok":
        info = await _resolve_tiktok_channel(username)
    else:
        info = await _resolve_instagram_channel(username)

    row = {
        "user_id": user["id"],
        "ig_username": username,
        "ig_user_id": info.get("channel_id", ""),
        "display_name": info.get("display_name", username),
        "profile_pic_url": info.get("profile_pic_url"),
        "follower_count": info.get("follower_count", info.get("subscriber_count")),
        "category": body.category,
        "platform": body.platform,
        "is_active": True,
    }

    try:
        resp = sb.table("radar_channels").insert(row).execute()
    except Exception as e:
        if "duplicate" in str(e).lower() or "23505" in str(e):
            # Already exists but maybe inactive — reactivate
            existing = sb.table("radar_channels").select("*").eq("user_id", user["id"]).eq("ig_username", username).single().execute()
            if existing.data:
                sb.table("radar_channels").update({"is_active": True}).eq("id", existing.data["id"]).execute()
                return existing.data
            raise HTTPException(status_code=400, detail="이미 등록된 채널입니다.")
        raise HTTPException(status_code=400, detail=f"채널 등록에 실패했습니다: {str(e)[:100]}")
    if not resp.data:
        raise HTTPException(status_code=400, detail="채널 등록에 실패했습니다.")
    return resp.data[0]


async def _resolve_instagram_channel(username: str) -> dict:
    try:
        info = await ig_looter.get_user_info(username)
        channel_id = info.get("ig_user_id", "")
        if not channel_id:
            channel_id = await ig_looter.get_user_id(username)
        return {
            "channel_id": channel_id,
            "display_name": info.get("display_name", username),
            "profile_pic_url": info.get("profile_pic_url"),
            "follower_count": info.get("follower_count"),
        }
    except (ConnectionError, TimeoutError) as e:
        logger.warning(f"Failed to resolve Instagram channel for {username}: {e}")
        return {"channel_id": "", "display_name": username}


async def _resolve_youtube_channel(query: str) -> dict:
    try:
        result = await yt_looter.search_channel(query)
        if result:
            info = await yt_looter.get_channel_info(result["channel_id"])
            return {
                "channel_id": info.get("channel_id", result["channel_id"]),
                "display_name": info.get("display_name", query),
                "profile_pic_url": info.get("profile_pic_url"),
                "subscriber_count": info.get("subscriber_count", 0),
            }
        return {"channel_id": "", "display_name": query}
    except (ConnectionError, TimeoutError) as e:
        logger.warning(f"Failed to resolve YouTube channel for {query}: {e}")
        return {"channel_id": "", "display_name": query}


async def _resolve_tiktok_channel(username: str) -> dict:
    """Resolve TikTok channel. ig_user_id stores secUid (needed for posts API)."""
    try:
        info = await tt_looter.get_user_info(username)
        return {
            "channel_id": info.get("sec_uid", ""),  # secUid stored as ig_user_id
            "display_name": info.get("display_name", username),
            "profile_pic_url": info.get("profile_pic_url"),
            "follower_count": info.get("follower_count"),
        }
    except (ConnectionError, TimeoutError) as e:
        logger.warning(f"Failed to resolve TikTok channel for {username}: {e}")
        return {"channel_id": "", "display_name": username}


@router.get("/channels", response_model=list[ChannelResponse])
async def list_channels(user: dict = Depends(get_current_user)):
    sb = get_supabase()
    resp = (
        sb.table("radar_channels")
        .select("*")
        .eq("user_id", user["id"])
        .eq("is_active", True)
        .order("created_at", desc=True)
        .execute()
    )
    return resp.data


@router.delete("/channels/{channel_id}")
async def delete_channel(channel_id: str, user: dict = Depends(get_current_user)):
    sb = get_supabase()
    ch = (
        sb.table("radar_channels")
        .select("id")
        .eq("id", channel_id)
        .eq("user_id", user["id"])
        .single()
        .execute()
    )
    if not ch.data:
        raise HTTPException(status_code=404, detail="채널을 찾을 수 없습니다")
    sb.table("radar_channels").update({"is_active": False}).eq("id", channel_id).execute()
    return {"ok": True}
