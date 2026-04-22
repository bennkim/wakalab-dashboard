"""Compare Structure — 구조 비교 + 유틸 함수들."""

import json
import logging
from typing import Any

from app.services.compare.db import _get_content_dna_value

logger = logging.getLogger(__name__)


def build_structure_comparison(dna_rows: list[dict], result_ids: list[str]) -> list[dict]:
    """content_dna 행들로부터 구조 비교 데이터 생성 (파트1)."""
    # result_id 순서 보존
    id_to_row = {r["result_id"]: r for r in dna_rows}
    rows_ordered = [id_to_row.get(rid, {}) for rid in result_ids]

    fields = [
        ("duration", "길이(초)"),
        ("platform", "플랫폼"),
        ("cut_count", "컷 수"),
        ("hook_type", "훅 타입"),
        ("hook_strength", "훅 강도"),
        ("first_3s_dynamics", "첫 3초 변화량"),
        ("block_sequence", "블록 순서"),
        ("appeal_distribution", "소구 분포"),
        ("cut_avg_duration", "컷 평균 길이"),
        ("dynamics_avg", "변화량 평균"),
        ("dynamics_std", "변화량 표준편차"),
        ("has_person", "인물 등장"),
        ("voice_type", "음성 타입"),
        ("has_text_overlay", "텍스트 오버레이"),
    ]

    comparison: list[dict] = []
    for field_key, field_label in fields:
        values = []
        for row in rows_ordered:
            val = row.get(field_key)
            # appeal_distribution은 JSON 문자열일 수 있음
            if field_key == "appeal_distribution" and isinstance(val, str):
                try:
                    val = json.loads(val)
                except (json.JSONDecodeError, TypeError):
                    pass
            values.append(val)
        comparison.append({"key": field_key, "label": field_label, "values": values})

    return comparison


# ---------------------------------------------------------------------------
# v2: 크로스 분석 — 로컬 계산 함수들
# ---------------------------------------------------------------------------

_HOOK_STRENGTH_ORDER = {"strong": 3, "moderate": 2, "weak": 1}

_WINNER_HIGHER = {"cut_count", "first_3s_dynamics", "dynamics_avg", "product_exposure_pct"}
_WINNER_LOWER = {"avg_cut_duration"}
_WINNER_STRONG = {"hook_strength"}


def _safe_float(v: Any) -> float | None:
    """값을 float로 변환. 실패하면 None."""
    if v is None:
        return None
    try:
        return float(v)
    except (ValueError, TypeError):
        return None


def _determine_winner(
    key: str,
    values: list[dict],
) -> tuple[str | None, str | None]:
    """winner_video_id, winner_reason 결정."""
    if key in _WINNER_HIGHER:
        nums = [(v["video_id"], _safe_float(v["raw_value"])) for v in values]
        valid = [(vid, n) for vid, n in nums if n is not None]
        if len(valid) < 2:
            return None, None
        best = max(valid, key=lambda x: x[1])
        # 모두 같으면 winner 없음
        if all(n == best[1] for _, n in valid):
            return None, None
        return best[0], f"higher_{key}"

    if key in _WINNER_LOWER:
        nums = [(v["video_id"], _safe_float(v["raw_value"])) for v in values]
        valid = [(vid, n) for vid, n in nums if n is not None]
        if len(valid) < 2:
            return None, None
        best = min(valid, key=lambda x: x[1])
        if all(n == best[1] for _, n in valid):
            return None, None
        return best[0], f"shorter_{key}"

    if key in _WINNER_STRONG:
        ranks = [(v["video_id"], _HOOK_STRENGTH_ORDER.get(str(v.get("raw_value", "")).lower(), 0)) for v in values]
        if not ranks:
            return None, None
        best = max(ranks, key=lambda x: x[1])
        if all(r == best[1] for _, r in ranks):
            return None, None
        return best[0], "stronger_hook"

    return None, None


def _extract_value(recipe: dict, key: str, job_id: str) -> dict:
    """RecipeJSON에서 비교 항목 하나를 추출하여 VideoValue dict 반환."""
    val: Any = None
    raw: float | None = None

    if key == "duration":
        val = recipe.get("meta", {}).get("duration")
        raw = _safe_float(val)
        if raw is not None:
            val = f"{int(raw)}s"

    elif key == "platform":
        val = recipe.get("identity", {}).get("platform", "")

    elif key == "cut_count":
        val = recipe.get("visual", {}).get("rhythm", {}).get("total_cuts")
        raw = _safe_float(val)

    elif key == "hook_type":
        # P10 hook_sub 우선, 없으면 P8 hook_type 폴백
        script_blocks = recipe.get("script", {}).get("blocks", [])
        hook_sub = None
        if isinstance(script_blocks, list):
            for blk in script_blocks:
                if isinstance(blk, dict) and blk.get("block") == "hook" and blk.get("hook_sub"):
                    hook_sub = blk["hook_sub"]
                    break
        if hook_sub:
            val = hook_sub
        else:
            val = (recipe.get("engagement") or {}).get("retention_analysis", {}).get("hook_type", "")

    elif key == "hook_strength":
        val = (recipe.get("engagement") or {}).get("retention_analysis", {}).get("hook_strength", "")
        raw_str = str(val).lower() if val else ""
        raw = float(_HOOK_STRENGTH_ORDER.get(raw_str, 0))

    elif key == "first_3s_dynamics":
        # content_dna에서 수치 조회 (recipe_json의 hook_scan.first_3s는 객체)
        dna_val = _get_content_dna_value(job_id, "first_3s_dynamics")
        if dna_val is not None:
            val = dna_val
        else:
            val = None
        raw = _safe_float(val)

    elif key == "flow_order":
        flow = recipe.get("script", {}).get("flow_order", [])
        if isinstance(flow, list):
            val = " → ".join(str(f) for f in flow)
        else:
            val = str(flow) if flow else ""

    elif key == "appeal_distribution":
        claims = recipe.get("product", {}).get("claims", [])
        if claims:
            type_counts: dict[str, int] = {}
            for c in claims:
                t = c.get("type", "unknown")
                type_counts[t] = type_counts.get(t, 0) + 1
            total = sum(type_counts.values())
            dist_parts = [f"{t} {round(cnt / total * 100)}%" for t, cnt in sorted(type_counts.items(), key=lambda x: -x[1])]
            val = ", ".join(dist_parts)
        else:
            val = ""

    elif key == "avg_cut_duration":
        val = recipe.get("visual", {}).get("rhythm", {}).get("avg_cut_duration")
        raw = _safe_float(val)
        if raw is not None:
            val = f"{raw:.2f}s"

    elif key == "dynamics_avg":
        # content_dna 우선, 없으면 recipe에서 계산
        dna_val = _get_content_dna_value(job_id, "dynamics_avg")
        if dna_val is not None:
            val = dna_val
        else:
            curve = recipe.get("visual", {}).get("rhythm", {}).get("attention_curve", {})
            if isinstance(curve, dict):
                val = curve.get("avg")
            elif isinstance(curve, list) and curve:
                nums = [_safe_float(x) for x in curve]
                valid_nums = [n for n in nums if n is not None]
                val = round(sum(valid_nums) / len(valid_nums), 1) if valid_nums else None
        raw = _safe_float(val)

    elif key == "dynamics_std":
        # content_dna 우선
        dna_val = _get_content_dna_value(job_id, "dynamics_std")
        if dna_val is not None:
            val = dna_val
            raw = _safe_float(val)
        else:
            curve = recipe.get("visual", {}).get("rhythm", {}).get("attention_curve", {})
            nums: list[float] = []
            if isinstance(curve, dict):
                raw_vals = curve.get("values", [])
                if isinstance(raw_vals, list):
                    nums = [n for n in (_safe_float(x) for x in raw_vals) if n is not None]
            elif isinstance(curve, list):
                nums = [n for n in (_safe_float(x) for x in curve) if n is not None]
            if len(nums) >= 2:
                mean = sum(nums) / len(nums)
                variance = sum((x - mean) ** 2 for x in nums) / len(nums)
                std = variance ** 0.5
                val = round(std, 1)
                raw = float(val)
            else:
                val = None

    elif key == "human_presence":
        val = recipe.get("meta", {}).get("human_presence", {}).get("type", "")

    elif key == "voice_type":
        audio = recipe.get("style", {}).get("audio", recipe.get("meta", {}).get("audio", {}))
        if isinstance(audio, dict):
            parts = [k for k in ["voice", "narration", "music", "sfx"] if audio.get(k)]
            val = ", ".join(parts) if parts else None
        elif isinstance(audio, str):
            val = audio
        else:
            val = None
            logger.warning("[CROSS] audio is unexpected type | job_id=%s, type=%s", job_id, type(audio).__name__)

    elif key == "text_overlay":
        scenes = recipe.get("scenes", [])
        usage_set: set[str] = set()
        for scene in scenes:
            prod = scene.get("production", {})
            tu = prod.get("text_usage")
            if tu:
                if isinstance(tu, list):
                    usage_set.update(str(x) for x in tu)
                else:
                    usage_set.add(str(tu))
        val = ", ".join(sorted(usage_set)) if usage_set else ""

    elif key == "style_primary":
        val = recipe.get("style", {}).get("primary", "")

    elif key == "product_exposure_pct":
        val = recipe.get("meta", {}).get("product_exposure_pct")
        raw = _safe_float(val)
        if raw is not None:
            val = f"{int(raw)}%"

    elif key == "block_count":
        blocks = recipe.get("script", {}).get("blocks", [])
        val = len(blocks) if isinstance(blocks, list) else 0
        raw = float(val)

    # 최종 방어: value가 dict/list이면 문자열로 변환 ([object Object] 방지)
    if isinstance(val, (dict, list)):
        logger.warning("[CROSS] _extract_value returning object | key=%s, job_id=%s, type=%s", key, job_id, type(val).__name__)
        val = json.dumps(val, ensure_ascii=False) if val else None

    return {"video_id": job_id, "value": val, "raw_value": raw}


# 비교 항목 17개 정의: (key, label)
_STRUCTURE_ITEMS: list[tuple[str, str]] = [
    ("duration", "duration"),
    ("platform", "platform"),
    ("cut_count", "cut_count"),
    ("hook_type", "hook_type"),
    ("hook_strength", "hook_strength"),
    ("first_3s_dynamics", "first_3s_dynamics"),
    ("flow_order", "flow_order"),
    ("appeal_distribution", "appeal_distribution"),
    ("avg_cut_duration", "avg_cut_duration"),
    ("dynamics_avg", "dynamics_avg"),
    ("dynamics_std", "dynamics_std"),
    ("human_presence", "human_presence"),
    ("voice_type", "voice_type"),
    ("text_overlay", "text_overlay"),
    ("style_primary", "style_primary"),
    ("product_exposure_pct", "product_exposure_pct"),
    ("block_count", "block_count"),
]


def build_structure_comparison_v2(
    recipe_jsons: list[dict],
    job_ids: list[str],
) -> dict[str, Any]:
    """RecipeJSON 기반 구조 비교 데이터 생성 (v2 — 로컬 계산)."""
    items: list[dict] = []
    for key, label in _STRUCTURE_ITEMS:
        values = [_extract_value(rj, key, jid) for rj, jid in zip(recipe_jsons, job_ids)]
        winner_id, winner_reason = _determine_winner(key, values)
        items.append({
            "key": key,
            "label": label,
            "values": values,
            "winner_video_id": winner_id,
            "winner_reason": winner_reason,
        })
    return {"items": items}


# AppealType 7종
_APPEAL_TYPES = [
    "composition", "function", "experience", "trust",
    "value", "comparison", "emotion",
]


def build_appeal_comparison(
    recipe_jsons: list[dict],
    job_ids: list[str],
) -> dict[str, Any]:
    """RecipeJSON의 product.claims[]에서 소구 유형별 비교 데이터 생성."""
    # 영상별 claims 집계
    video_data: list[dict[str, Any]] = []  # [{type: {count, claims[]}}]
    for rj, jid in zip(recipe_jsons, job_ids):
        claims = rj.get("product", {}).get("claims", [])
        type_map: dict[str, dict[str, Any]] = {}
        for c in claims:
            t = c.get("type", "unknown")
            if t not in type_map:
                type_map[t] = {"count": 0, "claims": []}
            type_map[t]["count"] += 1
            type_map[t]["claims"].append(c)
        video_data.append({"job_id": jid, "type_map": type_map, "total": len(claims)})

    by_type: list[dict] = []
    for appeal_type in _APPEAL_TYPES:
        videos: list[dict] = []
        for vd in video_data:
            tm = vd["type_map"].get(appeal_type, {"count": 0, "claims": []})
            count = tm["count"]
            total = vd["total"]
            pct = round(count / total * 100) if total > 0 else 0

            # 대표 claim: 첫 번째 것
            rep_claim = None
            strategy = None
            if tm["claims"]:
                best = tm["claims"][0]
                rep_claim = best.get("claim", best.get("core_message"))
                strategy = best.get("strategy")

            videos.append({
                "video_id": vd["job_id"],
                "percentage": pct,
                "count": count,
                "representative_claim": rep_claim,
                "strategy": strategy,
            })
        by_type.append({
            "type": appeal_type,
            "type_label": appeal_type,  # 프론트에서 i18n 키로 변환
            "videos": videos,
        })

    return {
        "by_type": by_type,
        "strategy_summary": None,  # Phase 2에서 Gemini가 채움
    }
