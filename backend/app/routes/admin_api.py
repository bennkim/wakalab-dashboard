"""어드민 API — 등급 변경, 콘텐츠 라이브러리 등."""

import logging
import os

import boto3
from botocore.config import Config as BotoConfig
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel
from supabase import create_client

from app.auth import get_current_user
from app.config import (
    SUPABASE_URL,
    SUPABASE_SERVICE_KEY,
    R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY,
    R2_BUCKET_NAME,
    R2_ENDPOINT,
)
from app.services.quota import PLAN_LIMITS, update_plan

logger = logging.getLogger(__name__)
router = APIRouter()


def _get_supabase():
    return create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)


def _s3():
    return boto3.client(
        "s3",
        endpoint_url=R2_ENDPOINT,
        aws_access_key_id=R2_ACCESS_KEY_ID,
        aws_secret_access_key=R2_SECRET_ACCESS_KEY,
        config=BotoConfig(signature_version="s3v4"),
        region_name="auto",
    )


def _presign(s3, key: str) -> str | None:
    """Generate presigned URL for an R2 key, returns None on failure."""
    try:
        return s3.generate_presigned_url(
            "get_object",
            Params={"Bucket": R2_BUCKET_NAME, "Key": key},
            ExpiresIn=3600,
        )
    except (boto3.exceptions.Boto3Error, ConnectionError) as e:
        logger.error(f"Failed to generate presigned URL for key {key}: {e}")
        return None

# 어드민 유저 ID 목록 (환경변수 또는 기본값)
ADMIN_IDS = [
    s.strip()
    for s in os.getenv("ADMIN_IDS", "").split(",")
    if s.strip()
]


def _require_admin(user: dict) -> None:
    """어드민 권한 확인."""
    if user["id"] not in ADMIN_IDS:
        raise HTTPException(status_code=403, detail="Admin access required")


class PlanUpdateRequest(BaseModel):
    plan: str


@router.put("/user/{user_id}/plan")
async def change_user_plan(user_id: str, body: PlanUpdateRequest, request: Request):
    """사용자 등급 변경 (어드민 전용)."""
    admin = await get_current_user(request)
    _require_admin(admin)

    if body.plan not in PLAN_LIMITS:
        raise HTTPException(status_code=400, detail=f"Invalid plan: {body.plan}")

    result = update_plan(user_id, body.plan)
    logger.info("admin_plan_change admin=%s target=%s plan=%s", admin["id"], user_id, body.plan)
    return {"ok": True, **result}


# ─── Content Library ───


@router.get("/content")
async def admin_content_list(
    request: Request,
    category: str = "",
    platform: str = "",
    user_search: str = "",
    offset: int = 0,
    limit: int = 50,
):
    """어드민 콘텐츠 라이브러리 — presigned URL 변환 포함."""
    user = await get_current_user(request)
    _require_admin(user)

    sb = _get_supabase()
    resp = sb.rpc(
        "admin_content_library",
        {
            "filter_category": category,
            "filter_platform": platform,
            "search_user": user_search,
            "page_offset": offset,
            "page_limit": limit,
        },
    ).execute()
    items = resp.data or []

    s3 = None
    for item in items:
        thumb = item.get("thumbnail_url")
        if thumb and isinstance(thumb, str) and thumb.startswith("thumbnails/"):
            if s3 is None:
                s3 = _s3()
            item["thumbnail_url"] = _presign(s3, thumb) or thumb

        video = item.get("video_url")
        if video and isinstance(video, str) and video.startswith("uploads/"):
            if s3 is None:
                s3 = _s3()
            item["video_url"] = _presign(s3, video) or video

    return items


@router.get("/content/{result_id}")
async def admin_content_detail(result_id: str, request: Request):
    """콘텐츠 상세 — 모달용 영상 + 분석 요약."""
    user = await get_current_user(request)
    _require_admin(user)

    sb = _get_supabase()

    # result → recipe_json, job_id
    res = (
        sb.table("results")
        .select("recipe_json, job_id")
        .eq("id", result_id)
        .single()
        .execute()
    )
    if not res.data:
        raise HTTPException(status_code=404, detail="Result not found")

    recipe = res.data.get("recipe_json") or {}
    job_id = res.data.get("job_id")

    # job → video_url, thumbnail_url, platform, category
    video_url = None
    thumbnail_url = None
    job_platform = None
    job_category = None
    if job_id:
        job_res = (
            sb.table("jobs")
            .select("video_url, thumbnail_url, platform, category")
            .eq("id", job_id)
            .single()
            .execute()
        )
        if job_res.data:
            s3 = _s3()
            raw_video = job_res.data.get("video_url") or ""
            if raw_video.startswith("uploads/"):
                video_url = _presign(s3, raw_video)
            raw_thumb = job_res.data.get("thumbnail_url") or ""
            if raw_thumb.startswith("thumbnails/"):
                thumbnail_url = _presign(s3, raw_thumb)
            job_platform = job_res.data.get("platform")
            job_category = job_res.data.get("category")

    # Extract fields from recipe_json with safe .get()
    summary_obj = recipe.get("summary") if isinstance(recipe, dict) else {}
    summary_obj = summary_obj or {}
    summary_text = summary_obj.get("one_liner") or summary_obj.get("overview") or ""

    engagement = recipe.get("engagement") if isinstance(recipe, dict) else {}
    engagement = engagement or {}
    retention = engagement.get("retention") or {}
    hook_strength = retention.get("hook_strength") or ""
    hook_reason = retention.get("hook_reason") or ""

    visual = recipe.get("visual") if isinstance(recipe, dict) else {}
    visual = visual or {}
    attention_curve = visual.get("attention_curve") or visual.get("dynamics_curve") or []
    dynamics_score = None
    if isinstance(attention_curve, list) and len(attention_curve) >= 3:
        try:
            first3 = [float(v) for v in attention_curve[:3]]
            dynamics_score = round(sum(first3) / len(first3))
        except (TypeError, ValueError):
            pass

    evaluation = recipe.get("evaluation") if isinstance(recipe, dict) else {}
    evaluation = evaluation or {}
    overall_score = evaluation.get("overall_score")
    strengths = evaluation.get("strengths") or []
    improvements = evaluation.get("improvements") or []

    return {
        "video_url": video_url,
        "thumbnail_url": thumbnail_url,
        "summary": summary_text,
        "hook": {"strength": hook_strength, "reason": hook_reason},
        "dynamics_score": dynamics_score,
        "overall_score": overall_score,
        "category": job_category,
        "platform": job_platform,
        "coaching": {
            "strengths": strengths[:2] if isinstance(strengths, list) else [],
            "improvements": improvements[:2] if isinstance(improvements, list) else [],
        },
    }
