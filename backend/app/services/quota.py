"""Quota service — 6등급 회수 제한 관리 (free/pro/max/ultra/enterprise/god)."""

from __future__ import annotations

import logging
from datetime import datetime, timezone

from app.services.storage import _supabase

logger = logging.getLogger(__name__)

# 6등급 플랜별 기본 제한
PLAN_LIMITS: dict[str, dict[str, int]] = {
    "free":       {"analyze": 5,    "compare": 2,    "library": 20,    "radar": 1,   "guide": 3,    "script": 1,   "search": 10},
    "pro":        {"analyze": 50,   "compare": 20,   "library": 200,   "radar": 5,   "guide": 30,   "script": 10,  "search": 100},
    "max":        {"analyze": 150,  "compare": 60,   "library": 500,   "radar": 15,  "guide": 100,  "script": 30,  "search": 300},
    "ultra":      {"analyze": 500,  "compare": 200,  "library": 2000,  "radar": 50,  "guide": 300,  "script": 100, "search": 1000},
    "enterprise": {"analyze": 2000, "compare": 500,  "library": 10000, "radar": 200, "guide": 1000, "script": 500, "search": 5000},
    "god":        {},  # 무제한 — check_quota에서 바로 통과
}


def _make_defaults(plan: str) -> dict:
    """플랜에 맞는 quota 기본값 생성 (base/bonus/used 형태)."""
    limits = PLAN_LIMITS.get(plan, PLAN_LIMITS["free"])
    return {
        feature: {"base": limit, "bonus": 0, "used": 0}
        for feature, limit in limits.items()
    }


def _migrate_legacy_quota(quotas: dict) -> dict:
    """기존 {limit, used} 형태를 {base, bonus, used}로 변환."""
    migrated = {}
    for feature, val in quotas.items():
        if "base" in val:
            # 이미 새 형태
            migrated[feature] = val
        else:
            # 레거시: limit/used → base/bonus/used
            migrated[feature] = {
                "base": val.get("limit", 0),
                "bonus": 0,
                "used": val.get("used", 0),
            }
    return migrated


def get_or_create_quota(user_id: str) -> dict:
    """사용자 quota 조회. 없으면 free 기본값으로 생성. 레거시 형태 자동 마이그레이션.
    리셋 없음 — 계정당 총 누적 제한."""
    sb = _supabase()
    try:
        resp = (
            sb.table("user_quotas")
            .select("*")
            .eq("user_id", user_id)
            .maybe_single()
            .execute()
        )
    except Exception:
        resp = None
    if resp and resp.data:
        row = resp.data
        quotas = row["quotas"]

        # 레거시 형태 감지 및 마이그레이션
        needs_migration = any("base" not in v for v in quotas.values()) if quotas else False
        if needs_migration:
            quotas = _migrate_legacy_quota(quotas)
            row["quotas"] = quotas
            sb.table("user_quotas").update({
                "quotas": quotas,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }).eq("user_id", user_id).execute()
            logger.info("quota_legacy_migrated user_id=%s", user_id)

        return row

    # 신규 생성
    new_row = {
        "user_id": user_id,
        "plan": "free",
        "quotas": _make_defaults("free"),
    }
    insert_resp = sb.table("user_quotas").insert(new_row).execute()
    return insert_resp.data[0] if insert_resp.data else new_row


def check_quota(user_id: str, feature: str) -> dict | None:
    """quota 체크. 초과 시 상세 dict 반환, 여유 있으면 None."""
    row = get_or_create_quota(user_id)
    plan = row.get("plan", "free")

    # god 등급은 항상 통과
    if plan == "god":
        return None

    quotas = row["quotas"]
    feat = quotas.get(feature)
    if not feat:
        return None  # 미정의 feature는 제한 없음

    limit = feat["base"] + feat.get("bonus", 0)
    if feat["used"] >= limit:
        # Log free_limit_reached event
        try:
            sb = _supabase()
            sb.table("user_activity_logs").insert({
                "user_id": user_id,
                "action": "free_limit_reached",
                "metadata": {"feature_name": feature, "plan": plan},
            }).execute()
        except Exception as exc:
            logger.warning("free_limit_reached log failed: %s", exc)

        return {
            "error": "quota_exceeded",
            "feature": feature,
            "used": feat["used"],
            "limit": limit,
            "plan": plan,
        }
    return None


def increment_quota(user_id: str, feature: str) -> None:
    """사용 횟수 +1."""
    row = get_or_create_quota(user_id)

    # god 등급은 카운트만 (제한 없음)
    quotas = row["quotas"]
    if feature not in quotas:
        return
    quotas[feature]["used"] += 1
    sb = _supabase()
    sb.table("user_quotas").update({
        "quotas": quotas,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }).eq("user_id", user_id).execute()


def grant_bonus(user_id: str, bonuses: dict[str, int]) -> None:
    """보너스 회수 추가. bonuses = {"analyze": 5, "compare": 3, ...}"""
    row = get_or_create_quota(user_id)
    quotas = row["quotas"]
    for feature, amount in bonuses.items():
        if feature in quotas:
            quotas[feature]["bonus"] = quotas[feature].get("bonus", 0) + amount
    sb = _supabase()
    sb.table("user_quotas").update({
        "quotas": quotas,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }).eq("user_id", user_id).execute()
    logger.info("quota_bonus_granted user_id=%s bonuses=%s", user_id, bonuses)


def update_plan(user_id: str, new_plan: str) -> dict:
    """등급 변경. base를 새 등급 기준으로 변경, bonus는 유지."""
    if new_plan not in PLAN_LIMITS:
        raise ValueError(f"Unknown plan: {new_plan}")

    row = get_or_create_quota(user_id)
    quotas = row["quotas"]
    new_limits = PLAN_LIMITS.get(new_plan, {})

    if new_plan == "god":
        # god은 빈 quotas
        new_quotas = {}
    else:
        new_quotas = {}
        for feature, base_limit in new_limits.items():
            existing = quotas.get(feature, {})
            new_quotas[feature] = {
                "base": base_limit,
                "bonus": existing.get("bonus", 0),
                "used": existing.get("used", 0),
            }

    sb = _supabase()
    sb.table("user_quotas").update({
        "plan": new_plan,
        "quotas": new_quotas,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }).eq("user_id", user_id).execute()

    # user_profiles도 동기화
    sb.table("user_profiles").update({
        "plan": new_plan,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }).eq("id", user_id).execute()

    logger.info("plan_updated user_id=%s new_plan=%s", user_id, new_plan)
    return {"plan": new_plan, "quotas": new_quotas}
