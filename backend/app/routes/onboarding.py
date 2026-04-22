"""온보딩 & 추가정보 API — 보너스 지급 포함."""

import logging
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from app.auth import get_current_user
from app.services.quota import grant_bonus
from app.services.storage import _supabase

logger = logging.getLogger(__name__)
router = APIRouter()

# ─── 온보딩 보너스 ───

ONBOARDING_BONUS = {"analyze": 5, "compare": 3, "guide": 3}
EXTRA_INFO_BONUS = {"analyze": 10, "compare": 5, "guide": 5}


class OnboardingCompleteRequest(BaseModel):
    job_role: str | None = None
    company_type: str | None = None
    categories: list[str] = []
    acquisition_channel: str | None = None


class ExtraInfoCompleteRequest(BaseModel):
    company_name: str | None = None
    monthly_video_count: str | None = None
    team_size: str | None = None
    interested_features: list[str] = []


@router.post("/onboarding-complete")
async def onboarding_complete(body: OnboardingCompleteRequest, request: Request):
    """온보딩 설문 완료 → user_profiles 저장 + 보너스 지급."""
    user = await get_current_user(request)
    user_id = user["id"]
    sb = _supabase()

    # 중복 방지: 이미 완료했으면 보너스 재지급 안 함
    profile_resp = (
        sb.table("user_profiles")
        .select("onboarding_completed")
        .eq("user_id", user_id)
        .maybe_single()
        .execute()
    )
    already_completed = profile_resp and profile_resp.data and profile_resp.data.get("onboarding_completed")

    # user_profiles 저장
    now = datetime.now(timezone.utc).isoformat()
    sb.table("user_profiles").upsert({
        "id": user_id,
        "user_id": user_id,
        "job_role": body.job_role,
        "company_type": body.company_type,
        "categories": body.categories if body.categories else None,
        "acquisition_channel": body.acquisition_channel,
        "onboarding_completed": True,
        "onboarding_completed_at": now,
    }, on_conflict="user_id").execute()

    # 보너스 지급 (최초 1회만)
    bonus = {}
    if not already_completed:
        grant_bonus(user_id, ONBOARDING_BONUS)
        bonus = ONBOARDING_BONUS
        logger.info("onboarding_bonus_granted user_id=%s", user_id)

    return {"ok": True, "bonus": bonus}


@router.post("/extra-info-complete")
async def extra_info_complete(body: ExtraInfoCompleteRequest, request: Request):
    """분석 대기 중 추가정보 완료 → user_profiles 저장 + 보너스 지급."""
    user = await get_current_user(request)
    user_id = user["id"]
    sb = _supabase()

    # 중복 방지
    profile_resp = (
        sb.table("user_profiles")
        .select("extra_info_completed")
        .eq("user_id", user_id)
        .maybe_single()
        .execute()
    )
    already_completed = profile_resp and profile_resp.data and profile_resp.data.get("extra_info_completed")

    # user_profiles 저장
    now = datetime.now(timezone.utc).isoformat()
    sb.table("user_profiles").upsert({
        "id": user_id,
        "user_id": user_id,
        "company_name": body.company_name,
        "monthly_video_count": body.monthly_video_count,
        "team_size": body.team_size,
        "interested_features": body.interested_features if body.interested_features else None,
        "extra_info_completed": True,
        "extra_info_completed_at": now,
    }, on_conflict="user_id").execute()

    # 보너스 지급 (최초 1회만)
    bonus = {}
    if not already_completed:
        grant_bonus(user_id, EXTRA_INFO_BONUS)
        bonus = EXTRA_INFO_BONUS
        logger.info("extra_info_bonus_granted user_id=%s", user_id)

    return {"ok": True, "bonus": bonus}


class UpdateLanguageRequest(BaseModel):
    preferred_language: str


@router.patch("/user/profile/language")
async def update_preferred_language(body: UpdateLanguageRequest, request: Request):
    """사용자 선호 언어 업데이트."""
    if body.preferred_language not in ("ko", "en", "ja"):
        raise HTTPException(status_code=400, detail="Supported languages: ko, en, ja")
    user = await get_current_user(request)
    user_id = user["id"]
    sb = _supabase()
    sb.table("user_profiles").upsert({
        "id": user_id,
        "user_id": user_id,
        "preferred_language": body.preferred_language,
    }, on_conflict="user_id").execute()
    return {"ok": True}


@router.get("/user/profile")
async def get_user_profile(request: Request):
    """현재 사용자 프로필 조회 (온보딩 상태 포함)."""
    user = await get_current_user(request)
    user_id = user["id"]
    sb = _supabase()

    resp = (
        sb.table("user_profiles")
        .select("*")
        .eq("user_id", user_id)
        .maybe_single()
        .execute()
    )

    if resp and resp.data:
        return resp.data

    # 프로필 없으면 기본값 반환
    return {
        "user_id": user_id,
        "onboarding_completed": False,
        "extra_info_completed": False,
    }
