"""Quota API — 사용자 회수 제한 조회 + Pro 무료체험."""

import logging
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional

from app.auth import get_current_user
from app.middleware.permissions import get_current_user_with_plan, ROLE_PERMISSIONS
from app.services.quota import get_or_create_quota, grant_bonus, update_plan
from app.services.storage import _supabase

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get("/quota")
async def get_quota(user: dict = Depends(get_current_user)):
    """현재 사용자의 quota 상태 반환."""
    row = get_or_create_quota(user["id"])
    return {
        "plan": row["plan"],
        "quotas": row["quotas"],
        "reset_at": row["reset_at"],
    }


class SurveyBonusRequest(BaseModel):
    satisfaction: str = ""
    desired_features: str = ""
    price_range: str = ""


@router.post("/quota/survey-bonus")
async def survey_bonus(body: SurveyBonusRequest, user: dict = Depends(get_current_user)):
    """간단 설문 제출 → 5회 보너스. 1회만 허용."""
    sb = _supabase()
    try:
        existing = sb.table("user_activity_logs").select("id").eq("user_id", user["id"]).eq("action", "survey_bonus_request").limit(1).execute()
        if existing and existing.data:
            row = get_or_create_quota(user["id"])
            return {"plan": row["plan"], "quotas": row["quotas"]}
    except Exception as e:
        logger.warning("survey_bonus duplicate check failed: %s", e)

    try:
        sb.table("user_activity_logs").insert({
            "user_id": user["id"],
            "action": "survey_bonus_request",
            "metadata": {"satisfaction": body.satisfaction, "desired_features": body.desired_features, "price_range": body.price_range},
        }).execute()
    except Exception as e:
        logger.warning("survey_bonus log failed: %s", e)

    grant_bonus(user["id"], {"analyze": 5, "compare": 2, "guide": 3})
    logger.info("survey_bonus_granted user_id=%s", user["id"])

    row = get_or_create_quota(user["id"])
    return {"plan": row["plan"], "quotas": row["quotas"]}


class ProTrialRequest(BaseModel):
    satisfaction: str          # 분석 결과 만족도 (very_satisfied, satisfied, neutral, unsatisfied)
    useful_features: list[str] # 유용했던 기능
    desired_features: str      # 추가로 원하는 기능 (자유 입력)
    price_range: str           # 적정 가격대 (free, under_10k, under_30k, under_50k, over_50k)
    recommendation: str        # 추천 의향 (definitely, probably, not_sure, no)


@router.post("/quota/pro-trial")
async def activate_pro_trial(body: ProTrialRequest, user: dict = Depends(get_current_user)):
    """서비스 피드백 제출 → Pro 플랜 7일 무료체험 활성화. 1회만 허용."""
    sb = _supabase()

    # 중복 방지
    try:
        existing = sb.table("user_activity_logs").select("id").eq("user_id", user["id"]).eq("action", "pro_trial_activated").limit(1).execute()
        if existing and existing.data:
            row = get_or_create_quota(user["id"])
            return {"plan": row["plan"], "quotas": row["quotas"], "trial_expires_at": None}
    except Exception as e:
        logger.warning("pro_trial duplicate check failed: %s", e)

    # 피드백 기록
    trial_expires = (datetime.now(timezone.utc) + timedelta(days=7)).isoformat()
    try:
        sb.table("user_activity_logs").insert({
            "user_id": user["id"],
            "action": "pro_trial_activated",
            "metadata": {
                "satisfaction": body.satisfaction,
                "useful_features": body.useful_features,
                "desired_features": body.desired_features,
                "price_range": body.price_range,
                "recommendation": body.recommendation,
                "trial_expires_at": trial_expires,
            },
        }).execute()
    except Exception as e:
        logger.warning("pro_trial log failed: %s", e)

    # Pro 플랜으로 업그레이드 (used 카운트 유지)
    update_plan(user["id"], "pro")
    logger.info("pro_trial_activated user_id=%s expires=%s", user["id"], trial_expires)

    row = get_or_create_quota(user["id"])
    return {
        "plan": row["plan"],
        "quotas": row["quotas"],
        "trial_expires_at": trial_expires,
    }


@router.get("/me")
async def get_me(user: dict = Depends(get_current_user_with_plan)):
    """현재 사용자 정보 + plan + permissions + quotas."""
    row = get_or_create_quota(user["id"])
    plan = row.get("plan", "free")
    perms = ROLE_PERMISSIONS.get(plan, ROLE_PERMISSIONS["free"])

    return {
        "user_id": user["id"],
        "email": user["email"],
        "plan": plan,
        "permissions": perms,
        "quotas": row["quotas"],
        "reset_at": row["reset_at"],
    }
