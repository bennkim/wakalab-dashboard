"""Compare Report — 레시피 추출 + 저장 함수들."""

import logging
from typing import Any

from app.services.storage import _supabase

logger = logging.getLogger(__name__)


def extract_recipe_summary(recipe: dict) -> dict[str, Any]:
    """RecipeJSON에서 Gemini에 전달할 핵심 필드만 추출. 토큰 절약."""
    identity = recipe.get("identity", {})
    meta = recipe.get("meta", {})
    summary_sec = recipe.get("summary", {})
    style = recipe.get("style", {})
    script = recipe.get("script", {})
    product = recipe.get("product", {})
    engagement = recipe.get("engagement") or {}
    retention = engagement.get("retention_analysis", {})
    evaluation = recipe.get("evaluation") or {}
    visual = recipe.get("visual", {})
    rhythm = visual.get("rhythm", {})

    # claims 유형별 비율
    claims = product.get("claims", [])
    claims_summary: dict[str, int] = {}
    for c in claims:
        t = c.get("type", "unknown")
        claims_summary[t] = claims_summary.get(t, 0) + 1
    total_claims = sum(claims_summary.values())
    if total_claims > 0:
        claims_ratio = {t: f"{round(cnt / total_claims * 100)}%" for t, cnt in claims_summary.items()}
    else:
        claims_ratio = {}

    # evaluation strengths/improvements 상위 3개
    checklist = evaluation.get("checklist", {})
    # checklist가 list(항목 배열)일 수 있음 — dict가 아니면 빈 dict로 폴백
    if not isinstance(checklist, dict):
        checklist = {}
    strengths_raw = checklist.get("strengths", evaluation.get("strengths", []))
    improvements_raw = checklist.get("improvements", evaluation.get("improvements", []))
    if isinstance(strengths_raw, list):
        strengths = strengths_raw[:3]
    else:
        strengths = []
    if isinstance(improvements_raw, list):
        improvements = improvements_raw[:3]
    else:
        improvements = []

    # checklist score — checklist가 list(항목배열)이면 직접 사용
    raw_checklist = evaluation.get("checklist", [])
    checklist_items = raw_checklist if isinstance(raw_checklist, list) else checklist.get("items", [])
    if isinstance(checklist_items, list) and checklist_items:
        passed = sum(1 for it in checklist_items if isinstance(it, dict) and it.get("passed"))
        checklist_score = f"{passed}/{len(checklist_items)}"
    else:
        checklist_score = None

    # hook_scan
    hook_scan = retention.get("hook_scan", {})

    return {
        "identity": {
            "name": identity.get("name"),
            "brand": identity.get("brand"),
            "category_ko": identity.get("category_ko"),
            "platform": identity.get("platform"),
            "target_audience": identity.get("target_audience"),
        },
        "meta": {
            "duration": meta.get("duration"),
            "audio": meta.get("audio"),
            "human_presence": meta.get("human_presence"),
            "product_exposure_pct": meta.get("product_exposure_pct"),
            "product_first_appear": meta.get("product_first_appear"),
        },
        "summary": {"strategy": summary_sec.get("strategy")},
        "style": {
            "primary": style.get("primary"),
            "secondary": style.get("secondary"),
            "distribution": style.get("distribution"),
        },
        "script": {
            "flow_order": script.get("flow_order"),
            "alpha_summary": script.get("alpha_summary"),
            "blocks_count": len(script.get("blocks", [])),
        },
        "product": {
            "claims_summary": claims_ratio,
            "purchase_reasons": product.get("purchase_reasons"),
            "core_selling_point": product.get("core_selling_point"),
        },
        "engagement": {
            "hook_strength": retention.get("hook_strength"),
            "hook_type": retention.get("hook_type"),
            "hook_reason": retention.get("hook_reason"),
            "hook_scan": {
                "first_3s": hook_scan.get("first_3s"),
                "first_8s": hook_scan.get("first_8s"),
            },
            "share_triggers": engagement.get("share_triggers"),
            "comment_triggers": engagement.get("comment_triggers"),
            "rewatch_triggers": engagement.get("rewatch_triggers"),
        },
        "evaluation": {
            "summary": evaluation.get("summary"),
            "core_persuasion": evaluation.get("core_persuasion"),
            "checklist_score": checklist_score,
            "strengths": strengths,
            "improvements": improvements,
        },
        "visual": {
            "rhythm": {
                "total_cuts": rhythm.get("total_cuts"),
                "avg_cut_duration": rhythm.get("avg_cut_duration"),
                "cut_rhythm": rhythm.get("cut_rhythm"),
                "tempo_level": rhythm.get("tempo_level"),
                "attention_arc": rhythm.get("attention_arc"),
            },
        },
    }


def _extract_script_text(recipe_json: dict) -> str:
    """recipe_json에서 대본 원문을 시간순 텍스트로 추출.

    Returns:
        "[0:00] 잠깐, 잠깐, 잠깐만요!\n[0:01] 지금 비밀 댓글 떴어요!\n..."
        또는 "" (대본 없음)
    """
    script = recipe_json.get("script", {})
    blocks = script.get("blocks", [])
    if not blocks:
        return ""

    lines = []
    for block in blocks:
        text = block.get("text", "").strip()
        time_range = block.get("time_range", [0, 0])
        if text and isinstance(time_range, list) and len(time_range) >= 1:
            start = time_range[0]
            minutes = int(start // 60)
            seconds = int(start % 60)
            lines.append(f"[{minutes}:{seconds:02d}] {text}")

    return "\n".join(lines)


def save_comparison_report(
    user_id: str,
    scenario: str,
    base_result_id: str | None,
    result_ids: list[str],
    claim_matching: dict,
    coaching: dict,
) -> dict:
    """comparison_reports 테이블에 저장 후 반환."""
    sb = _supabase()
    row = {
        "user_id": user_id,
        "scenario": scenario,
        "base_result_id": base_result_id,
        "result_ids": result_ids,
        "claim_matching": claim_matching,
        "coaching": coaching,
    }
    resp = sb.table("comparison_reports").insert(row).execute()
    return resp.data[0] if resp.data else row
