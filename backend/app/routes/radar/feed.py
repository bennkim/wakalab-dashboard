"""Radar — 피드/수집."""

from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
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


PERIOD_MAP = {
    "24h": timedelta(hours=24),
    "7d": timedelta(days=7),
    "30d": timedelta(days=30),
    "90d": timedelta(days=90),
}

SORT_MAP = {
    "spike": ("spike_multiplier", True),
    "engagement": ("engagement_rate", True),
    "views": ("view_count", True),
    "recent": ("posted_at", True),
}


# ─── Reel Feed ───


@router.get("/feed")
async def get_feed(
    channel_id: Optional[str] = Query(None),
    platform: Optional[str] = Query(None),
    period: str = Query("30d"),
    min_spike: float = Query(1.0),
    min_views: int = Query(0),
    min_engagement: float = Query(0),
    keyword: Optional[str] = Query(None),
    sort: str = Query("spike"),
    page: int = Query(1, ge=1),
    limit: int = Query(30, ge=1, le=100),
    user: dict = Depends(get_current_user),
):
    sb = get_supabase()

    ch_resp = (
        sb.table("radar_channels")
        .select("id")
        .eq("user_id", user["id"])
        .eq("is_active", True)
        .execute()
    )
    user_channel_ids = [c["id"] for c in ch_resp.data]
    if not user_channel_ids:
        return {"reels": [], "total": 0}

    query = sb.table("radar_reels").select(
        "*, radar_channels!inner(id, ig_username, display_name, profile_pic_url, follower_count, category, avg_views_30d, platform)",
        count="exact",
    )

    if channel_id and channel_id in user_channel_ids:
        query = query.eq("channel_id", channel_id)
    else:
        query = query.in_("channel_id", user_channel_ids)

    if platform:
        query = query.eq("platform", platform)

    delta = PERIOD_MAP.get(period, timedelta(days=30))
    cutoff = (datetime.now(timezone.utc) - delta).isoformat()
    query = query.gte("posted_at", cutoff)

    if min_spike > 1.0:
        query = query.gte("spike_multiplier", min_spike)
    if min_views > 0:
        query = query.gte("view_count", min_views)
    if min_engagement > 0:
        query = query.gte("engagement_rate", min_engagement)
    if keyword:
        query = query.ilike("caption", f"%{keyword}%")

    sort_col, sort_desc = SORT_MAP.get(sort, ("spike_multiplier", True))
    query = query.order(sort_col, desc=sort_desc)

    offset = (page - 1) * limit
    query = query.range(offset, offset + limit - 1)

    resp = query.execute()

    reels = []
    for row in resp.data:
        channel_data = row.pop("radar_channels", {})
        row["channel"] = channel_data
        reels.append(row)

    return {"reels": reels, "total": resp.count or 0}


# ─── Collection Triggers ───

COLLECTORS = {
    "instagram": "_collect_reels_for_channel",
    "youtube": "_collect_shorts_for_channel",
    "tiktok": "_collect_tiktoks_for_channel",
}


@router.post("/collect/{channel_id}")
async def collect_channel(channel_id: str, user: dict = Depends(get_current_user)):
    sb = get_supabase()
    ch = (
        sb.table("radar_channels")
        .select("*")
        .eq("id", channel_id)
        .eq("user_id", user["id"])
        .single()
        .execute()
    )
    if not ch.data:
        raise HTTPException(status_code=404, detail="채널을 찾을 수 없습니다")

    channel = ch.data
    try:
        collected = await _dispatch_collect(sb, channel)
        # Clear error on success
        sb.table("radar_channels").update({
            "last_error": None,
            "last_error_at": None,
        }).eq("id", channel_id).execute()
        return {"ok": True, "collected": collected}
    except (ConnectionError, TimeoutError) as e:
        logger.error(f"Collection failed for channel {channel_id}: {e}")
        # Record error but keep existing data
        sb.table("radar_channels").update({
            "last_error": str(e)[:200],
            "last_error_at": datetime.now(timezone.utc).isoformat(),
        }).eq("id", channel_id).execute()
        raise HTTPException(status_code=502, detail=f"수집에 실패했습니다: {str(e)[:100]}")


@router.post("/collect-all")
async def collect_all(user: dict = Depends(get_current_user)):
    sb = get_supabase()
    channels = (
        sb.table("radar_channels")
        .select("*")
        .eq("user_id", user["id"])
        .eq("is_active", True)
        .execute()
    )

    total = 0
    for channel in channels.data:
        try:
            total += await _dispatch_collect(sb, channel)
            sb.table("radar_channels").update({
                "last_error": None,
                "last_error_at": None,
            }).eq("id", channel["id"]).execute()
        except (ConnectionError, TimeoutError) as e:
            logger.warning(f"Collection failed for channel {channel['id']}: {e}")
            sb.table("radar_channels").update({
                "last_error": str(e)[:200],
                "last_error_at": datetime.now(timezone.utc).isoformat(),
            }).eq("id", channel["id"]).execute()
            continue

    return {"ok": True, "collected": total}


class AnalyzeReelResponse(BaseModel):
    job_id: str
    reel_id: str


@router.put("/reels/{reel_id}/analyze")
async def analyze_reel(reel_id: str, user: dict = Depends(get_current_user)):
    """Link a radar reel to the analysis pipeline — creates a job and updates reel record.
    영상 다운로드/업로드/분석은 백그라운드 스레드에서 수행합니다."""
    sb = get_supabase()

    # Verify reel exists and user has access
    try:
        reel_resp = (
            sb.table("radar_reels")
            .select("*, radar_channels(user_id)")
            .eq("id", reel_id)
            .single()
            .execute()
        )
    except (ConnectionError, TimeoutError) as e:
        logger.error(f"Failed to fetch reel {reel_id}: {e}")
        raise HTTPException(status_code=404, detail="릴을 찾을 수 없습니다")
    if not reel_resp.data:
        raise HTTPException(status_code=404, detail="릴을 찾을 수 없습니다")
    reel = reel_resp.data
    source = reel.get("source", "channel")
    if source == "channel":
        ch_data = reel.get("radar_channels")
        if ch_data and ch_data.get("user_id") != user["id"]:
            raise HTTPException(status_code=403, detail="권한이 없습니다")

    # If already analyzed, return existing job_id
    if reel.get("job_id"):
        return {"job_id": reel["job_id"], "reel_id": reel_id}

    # Build video URL
    platform = reel.get("platform", "instagram")
    shortcode = reel.get("shortcode", "")
    if platform == "youtube":
        video_url = f"https://www.youtube.com/shorts/{shortcode}"
    elif platform == "tiktok":
        video_url = reel.get("video_url") or f"https://www.tiktok.com/video/{shortcode}"
    else:
        video_url = reel.get("video_url") or f"https://www.instagram.com/reel/{shortcode}/"

    # SSRF 방어: 도메인 화이트리스트 검증
    from app.routes.analyze import _validate_url
    if not _validate_url(video_url):
        raise HTTPException(status_code=400, detail=f"지원하지 않는 도메인: {video_url[:50]}")

    import uuid as _uuid

    # Create job + update reel atomically (둘 다 먼저 DB에 기록)
    job_id = str(_uuid.uuid4())
    filename = video_url.split("?")[0].split("/")[-1] or "video.mp4"
    from pathlib import Path
    if not Path(filename).suffix:
        filename += ".mp4"

    sb.table("jobs").insert({
        "id": job_id,
        "user_id": user["id"],
        "status": "pending",
        "video_name": filename,
        "video_size_mb": 0,
        "video_url": "",
        "title": (reel.get("caption") or "")[:80] or shortcode or "Untitled",
        "thumbnail_url": reel.get("thumbnail_url", ""),
        "channel_name": reel.get("channel_name") or (reel.get("radar_channels") or {}).get("ig_username", ""),
        "source_url": video_url,
        "posted_at": reel.get("posted_at"),
    }).execute()

    sb.table("radar_reels").update({
        "job_id": job_id,
        "is_analyzed": True,
    }).eq("id", reel_id).execute()

    # 영상 다운로드 + R2 업로드 + 분석을 백그라운드 스레드에서 실행
    def _bg_download_and_analyze(job_id: str, video_url: str, filename: str):
        """백그라운드: 영상 다운로드 → R2 업로드 → 파이프라인 실행"""
        import httpx
        import boto3
        from botocore.config import Config as BotoConfig
        from app.config import (
            R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_ENDPOINT,
        )
        from app.worker import run_analysis

        bg_sb = get_supabase()
        try:
            # Download video (동기 httpx)
            with httpx.Client(follow_redirects=True, timeout=120.0) as client:
                resp = client.get(video_url)
                resp.raise_for_status()

            video_bytes = resp.content
            file_size_mb = len(video_bytes) / (1024 * 1024)

            # Upload to R2
            r2_key = f"uploads/{_uuid.uuid4()}/{filename}"
            s3 = boto3.client(
                "s3", endpoint_url=R2_ENDPOINT,
                aws_access_key_id=R2_ACCESS_KEY_ID,
                aws_secret_access_key=R2_SECRET_ACCESS_KEY,
                config=BotoConfig(signature_version="s3v4"),
                region_name="auto",
            )
            s3.put_object(Bucket=R2_BUCKET_NAME, Key=r2_key, Body=video_bytes,
                          ContentType=resp.headers.get("content-type", "video/mp4"))

            # Update job with actual file info
            bg_sb.table("jobs").update({
                "video_url": r2_key,
                "video_size_mb": round(file_size_mb, 2),
                "status": "processing",
            }).eq("id", job_id).execute()

            # Run analysis pipeline
            run_analysis(job_id, r2_key, None, None)
        except Exception as e:
            logger.error(f"Background analyze failed for job {job_id}: {e}")
            bg_sb.table("jobs").update({
                "status": "failed",
                "error_message": f"영상 다운로드/분석 실패: {str(e)[:200]}",
            }).eq("id", job_id).execute()

    asyncio.get_event_loop().run_in_executor(
        None, _bg_download_and_analyze, job_id, video_url, filename,
    )

    return {"job_id": job_id, "reel_id": reel_id}


async def _dispatch_collect(sb, channel: dict) -> int:
    platform = channel.get("platform", "instagram")
    if platform == "youtube":
        return await _collect_shorts_for_channel(sb, channel)
    elif platform == "tiktok":
        return await _collect_tiktoks_for_channel(sb, channel)
    else:
        return await _collect_reels_for_channel(sb, channel)


# ─── Instagram Collection ───


async def _collect_reels_for_channel(sb, channel: dict) -> int:
    ig_user_id = channel.get("ig_user_id")
    if not ig_user_id:
        try:
            ig_user_id = await ig_looter.get_user_id(channel["ig_username"])
            sb.table("radar_channels").update({"ig_user_id": ig_user_id}).eq("id", channel["id"]).execute()
        except (ConnectionError, TimeoutError) as e:
            logger.warning(f"Failed to get Instagram user_id for {channel['ig_username']}: {e}")
            return 0

    try:
        raw_reels = await ig_looter.get_user_reels(ig_user_id, count=12)
    except (ConnectionError, TimeoutError) as e:
        logger.warning(f"Failed to get Instagram reels for user {ig_user_id}: {e}")
        return 0

    avg_views = channel.get("avg_views_30d", 0)
    if avg_views <= 0 and raw_reels:
        views_list = [r.get("view_count", 0) for r in raw_reels if r.get("view_count", 0) > 0]
        if views_list:
            avg_views = sum(views_list) / len(views_list)
            sb.table("radar_channels").update({"avg_views_30d": avg_views}).eq("id", channel["id"]).execute()

    count = 0
    for reel in raw_reels:
        views = reel.get("view_count", 0)
        likes = reel.get("like_count", 0)
        comments = reel.get("comment_count", 0)

        posted_at = reel.get("posted_at")
        if isinstance(posted_at, (int, float)):
            posted_at = datetime.fromtimestamp(posted_at, tz=timezone.utc).isoformat()

        row = {
            "channel_id": channel["id"],
            "ig_media_id": reel["ig_media_id"],
            "shortcode": reel.get("shortcode", ""),
            "thumbnail_url": reel.get("thumbnail_url", ""),
            "video_url": reel.get("video_url", ""),
            "caption": reel.get("caption", ""),
            "view_count": views,
            "like_count": likes,
            "comment_count": comments,
            "spike_multiplier": ig_looter.calc_spike(views, avg_views),
            "engagement_rate": ig_looter.calc_engagement(likes, comments, views),
            "comment_ratio": ig_looter.calc_comment_ratio(comments, likes),
            "platform": "instagram",
            "posted_at": posted_at,
        }

        try:
            sb.table("radar_reels").upsert(row, on_conflict="ig_media_id").execute()
            count += 1
        except (ConnectionError, TimeoutError) as e:
            logger.warning(f"Failed to upsert Instagram reel {reel.get('ig_media_id')}: {e}")
            continue

    return count


# ─── YouTube Collection ───


async def _collect_shorts_for_channel(sb, channel: dict) -> int:
    channel_id_yt = channel.get("ig_user_id")
    if not channel_id_yt:
        return 0

    try:
        raw_shorts = await yt_looter.get_channel_shorts(channel_id_yt, count=30)
    except (ConnectionError, TimeoutError) as e:
        logger.warning(f"Failed to get YouTube shorts for channel {channel_id_yt}: {e}")
        return 0

    detailed_shorts = []
    for short in raw_shorts:
        vid = short.get("video_id", "")
        if not vid:
            continue
        try:
            detail = await yt_looter.get_video_detail(vid)
            detail["thumbnail_url"] = short.get("thumbnail_url") or detail.get("thumbnail_url", "")
            detailed_shorts.append(detail)
        except (ConnectionError, TimeoutError) as e:
            logger.warning(f"Failed to get YouTube video detail for {vid}: {e}")
            detailed_shorts.append({
                "video_id": vid,
                "title": short.get("title", ""),
                "thumbnail_url": short.get("thumbnail_url", ""),
                "view_count": short.get("view_count", 0),
                "like_count": 0,
                "comment_count": 0,
                "published_at": "",
            })

    avg_views = channel.get("avg_views_30d", 0)
    if avg_views <= 0 and detailed_shorts:
        views_list = [s.get("view_count", 0) for s in detailed_shorts if s.get("view_count", 0) > 0]
        if views_list:
            avg_views = sum(views_list) / len(views_list)
            sb.table("radar_channels").update({"avg_views_30d": avg_views}).eq("id", channel["id"]).execute()

    count = 0
    for short in detailed_shorts:
        vid = short.get("video_id", "")
        views = short.get("view_count", 0)
        likes = short.get("like_count", 0)
        comments = short.get("comment_count", 0)

        row = {
            "channel_id": channel["id"],
            "ig_media_id": f"yt_{vid}",
            "shortcode": vid,
            "thumbnail_url": short.get("thumbnail_url", ""),
            "video_url": f"https://www.youtube.com/shorts/{vid}",
            "caption": short.get("title", ""),
            "view_count": views,
            "like_count": likes,
            "comment_count": comments,
            "spike_multiplier": yt_looter.calc_spike(views, avg_views),
            "engagement_rate": yt_looter.calc_engagement(likes, comments, views),
            "comment_ratio": ig_looter.calc_comment_ratio(comments, likes),
            "platform": "youtube",
            "posted_at": short.get("published_at") or None,
        }

        try:
            sb.table("radar_reels").upsert(row, on_conflict="ig_media_id").execute()
            count += 1
        except (ConnectionError, TimeoutError) as e:
            logger.warning(f"Failed to upsert YouTube short {vid}: {e}")
            continue

    return count


# ─── TikTok Collection ───


async def _collect_tiktoks_for_channel(sb, channel: dict) -> int:
    sec_uid = channel.get("ig_user_id")  # secUid stored here
    if not sec_uid:
        # Try to fetch secUid
        try:
            info = await tt_looter.get_user_info(channel["ig_username"])
            sec_uid = info.get("sec_uid", "")
            if sec_uid:
                sb.table("radar_channels").update({"ig_user_id": sec_uid}).eq("id", channel["id"]).execute()
        except (ConnectionError, TimeoutError) as e:
            logger.warning(f"Failed to get TikTok user info for {channel['ig_username']}: {e}")
            return 0
    if not sec_uid:
        return 0

    try:
        raw_posts = await tt_looter.get_user_posts(sec_uid, count=20)
    except (ConnectionError, TimeoutError) as e:
        logger.warning(f"Failed to get TikTok posts for user {sec_uid}: {e}")
        return 0

    avg_views = channel.get("avg_views_30d", 0)
    if avg_views <= 0 and raw_posts:
        views_list = [p.get("view_count", 0) for p in raw_posts if p.get("view_count", 0) > 0]
        if views_list:
            avg_views = sum(views_list) / len(views_list)
            sb.table("radar_channels").update({"avg_views_30d": avg_views}).eq("id", channel["id"]).execute()

    count = 0
    for post in raw_posts:
        vid = post.get("video_id", "")
        views = post.get("view_count", 0)
        likes = post.get("like_count", 0)
        comments = post.get("comment_count", 0)

        posted_at = post.get("posted_at")
        if isinstance(posted_at, (int, float)):
            posted_at = datetime.fromtimestamp(posted_at, tz=timezone.utc).isoformat()

        row = {
            "channel_id": channel["id"],
            "ig_media_id": f"tt_{vid}",
            "shortcode": vid,
            "thumbnail_url": post.get("thumbnail_url", ""),
            "video_url": f"https://www.tiktok.com/@{channel['ig_username']}/video/{vid}",
            "caption": post.get("caption", ""),
            "view_count": views,
            "like_count": likes,
            "comment_count": comments,
            "spike_multiplier": tt_looter.calc_spike(views, avg_views),
            "engagement_rate": tt_looter.calc_engagement(likes, comments, views),
            "comment_ratio": tt_looter.calc_comment_ratio(comments, likes),
            "platform": "tiktok",
            "posted_at": posted_at,
        }

        try:
            sb.table("radar_reels").upsert(row, on_conflict="ig_media_id").execute()
            count += 1
        except (ConnectionError, TimeoutError) as e:
            logger.warning(f"Failed to upsert TikTok video {vid}: {e}")
            continue

    return count
