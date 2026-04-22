"""비교 분석 비동기 워커."""

import logging
from datetime import datetime, timezone
from typing import Any

from app.services.storage import _supabase
from app.services.compare import (
    resolve_result_ids,
    fetch_content_dna_rows,
    fetch_recipe_claims,
    build_structure_comparison,
    match_claims_via_gemini,
    generate_coaching_via_gemini,
    save_comparison_report,
    build_structure_comparison_v2,
    build_appeal_comparison,
    generate_cross_insights,
)
from app.services.quota import increment_quota
from app.services.retry import retry_on_gemini_error

logger = logging.getLogger(__name__)


def _unwrap_recipe(raw: Any) -> dict:
    """recipe_json의 video_recipe 래핑 해제. 구/신 포맷 모두 지원."""
    if not raw or not isinstance(raw, dict):
        return {}
    # 구버전: {"video_recipe": {...}}
    if "video_recipe" in raw and isinstance(raw["video_recipe"], dict):
        return raw["video_recipe"]
    return raw


def _fetch_recipe_jsons(job_ids: list[str]) -> list[dict]:
    """results 테이블에서 job_ids에 해당하는 recipe_json 조회. 순서 보존."""
    sb = _supabase()
    resp = (
        sb.table("results")
        .select("job_id, recipe_json")
        .in_("job_id", job_ids)
        .execute()
    )
    jid_to_recipe: dict[str, dict] = {}
    for r in (resp.data or []):
        if r.get("recipe_json"):
            jid_to_recipe[r["job_id"]] = _unwrap_recipe(r["recipe_json"])
    return [jid_to_recipe.get(jid, {}) for jid in job_ids]


def _build_video_summaries(
    job_ids: list[str],
    recipe_jsons: list[dict],
    target_job_id: str | None,
) -> list[dict[str, Any]]:
    """CrossAnalysisJSON.videos[] 구성."""
    sb = _supabase()
    # jobs 테이블에서 메타 정보 조회
    resp = (
        sb.table("jobs")
        .select("id, video_name, thumbnail_url")
        .in_("id", job_ids)
        .execute()
    )
    jid_to_job: dict[str, dict] = {r["id"]: r for r in (resp.data or [])}

    videos: list[dict] = []
    for jid, rj in zip(job_ids, recipe_jsons):
        job_row = jid_to_job.get(jid, {})
        identity = rj.get("identity", {})
        meta = rj.get("meta", {})
        videos.append({
            "job_id": jid,
            "video_name": job_row.get("video_name", ""),
            "thumbnail_url": job_row.get("thumbnail_url"),
            "identity": {
                "name": identity.get("name", ""),
                "brand": identity.get("brand"),
                "category_ko": identity.get("category_ko", ""),
                "platform": identity.get("platform", ""),
            },
            "meta": {
                "duration": meta.get("duration"),
            },
            "is_target": jid == target_job_id,
        })
    return videos


def _assemble_cross_analysis_json(
    mode: str,
    target_job_id: str | None,
    job_ids: list[str],
    recipe_jsons: list[dict],
    structure: dict,
    appeal: dict,
    insights_result: dict,
) -> dict[str, Any]:
    """CrossAnalysisJSON 최종 조립."""
    videos = _build_video_summaries(job_ids, recipe_jsons, target_job_id)
    # appeal_strategy_summary를 Gemini 결과에서 채움
    strategy_summary = insights_result.get("appeal_strategy_summary")
    if strategy_summary:
        appeal["strategy_summary"] = strategy_summary

    # 토큰 사용량 (Gemini가 반환한 경우)
    token_usage_raw = insights_result.get("_token_usage", {})
    total_input = token_usage_raw.get("input", 0) or 0
    total_output = token_usage_raw.get("output", 0) or 0
    # gemini-2.5-flash 추정 단가: input $0.15/1M, output $0.60/1M (3.5 thinking 기준)
    estimated_cost = (total_input * 0.15 + total_output * 0.60) / 1_000_000

    return {
        "schema_version": "1.0",
        "mode": mode,
        "target_video_id": target_job_id,
        "videos": videos,
        "summary": insights_result.get("summary", {"headline": "", "description": ""}),
        "insights": insights_result.get("insights", {"commonalities": [], "differences": []}),
        "structure_comparison": structure,
        "appeal_comparison": appeal,
        "pipeline": {
            "analyzed_at": datetime.now(timezone.utc).isoformat(),
            "model_version": "gemini-2.5-flash",
            "token_usage": {
                "total_input": total_input,
                "total_output": total_output,
                "estimated_cost_usd": round(estimated_cost, 6),
            },
        },
    }


def run_compare(
    job_id: str,
    result_ids: list[str],
    scenario: str,
    base_result_id: str | None,
    user_id: str,
    language: str = "ko",
    *,
    mode: str | None = None,
    target_job_id: str | None = None,
) -> None:
    """비교 분석 실행 + 결과 저장.

    v2 파라미터 mode/target_job_id가 있으면 CrossAnalysisJSON 기반,
    없으면 기존 v1 로직 실행.
    """
    sb = _supabase()

    def _update_progress(step: int, total: int, label: str) -> None:
        """진행 상태를 DB에 기록. 컬럼이 없어도 분석을 중단하지 않음."""
        try:
            sb.table("compare_jobs").update({
                "progress": {"step": step, "total": total, "label": label},
            }).eq("id", job_id).execute()
        except Exception as prog_err:
            logger.warning("progress update skipped: %s", prog_err)

    try:
        logger.info("[CROSS] Step 1/7: 요청 수신 | job_id=%s, mode=%s, target_job_id=%s, result_ids=%s",
                     job_id, mode, target_job_id, result_ids)

        sb.table("compare_jobs").update({
            "status": "processing",
            "started_at": datetime.now(timezone.utc).isoformat(),
        }).eq("id", job_id).execute()

        # ── Step 1: 데이터 준비 ──
        _update_progress(1, 7, "데이터 준비 중")
        resolved_ids = resolve_result_ids(result_ids)
        video_labels = [chr(65 + i) for i in range(len(result_ids))]

        # ── Step 2: 구조 분석 ──
        _update_progress(2, 7, "영상 구조 분석 중")
        dna_rows = fetch_content_dna_rows(resolved_ids)
        structure_v1 = build_structure_comparison(dna_rows, resolved_ids)
        claims_by_video = fetch_recipe_claims(resolved_ids)

        # ── Step 3: AI 소구점 매칭 ──
        _update_progress(3, 7, "AI 소구점 매칭 중")
        claim_matching = retry_on_gemini_error(
            match_claims_via_gemini, claims_by_video, video_labels,
            language=language, label=f"claim_matching:{job_id[:8]}",
        )

        # ── Step 4: AI 코칭 생성 ──
        _update_progress(4, 7, "AI 코칭 생성 중")
        coaching = retry_on_gemini_error(
            generate_coaching_via_gemini,
            label=f"coaching:{job_id[:8]}",
            scenario=scenario,
            base_result_id=base_result_id,
            dna_rows=dna_rows,
            claim_matching=claim_matching,
            video_labels=video_labels,
            result_ids=resolved_ids,
            language=language,
        )

        report = save_comparison_report(
            user_id=user_id,
            scenario=scenario,
            base_result_id=base_result_id,
            result_ids=resolved_ids,
            claim_matching=claim_matching,
            coaching=coaching,
        )

        increment_quota(user_id, "compare")

        result: dict[str, Any] = {
            "report_id": report.get("id"),
            "scenario": scenario,
            "base_result_id": base_result_id,
            "result_ids": resolved_ids,
            "video_labels": video_labels,
            "structure": structure_v1,
            "claim_matching": claim_matching,
            "coaching": coaching,
        }

        # ── Step 5: 크로스 비교 계산 ──
        effective_mode = mode or ("benchmark" if scenario == "A" else "pattern")
        effective_target = target_job_id or base_result_id

        _update_progress(5, 7, "크로스 비교 계산 중")
        recipe_jsons = _fetch_recipe_jsons(result_ids)
        structure_v2 = build_structure_comparison_v2(recipe_jsons, result_ids)
        appeal = build_appeal_comparison(recipe_jsons, result_ids)

        # ── Step 6: AI 인사이트 생성 ──
        _update_progress(6, 7, "AI 인사이트 생성 중")
        insights_result = retry_on_gemini_error(
            generate_cross_insights,
            label=f"cross_insights:{job_id[:8]}",
            recipe_jsons=recipe_jsons,
            job_ids=result_ids,
            mode=effective_mode,
            target_job_id=effective_target,
            language=language,
        )

        cross_analysis_json = _assemble_cross_analysis_json(
            mode=effective_mode,
            target_job_id=effective_target,
            job_ids=result_ids,
            recipe_jsons=recipe_jsons,
            structure=structure_v2,
            appeal=appeal,
            insights_result=insights_result,
        )

        # ── Step 7: 저장 ──
        _update_progress(7, 7, "결과 저장 중")

        sb.table("compare_jobs").update({
            "status": "completed",
            "result": result,
            "cross_analysis_json": cross_analysis_json,
            "completed_at": datetime.now(timezone.utc).isoformat(),
        }).eq("id", job_id).execute()

        logger.info("[CROSS] 완료 | compare_job_id=%s, status=completed", job_id)

    except Exception as e:
        import traceback
        logger.error("run_compare failed: %s\n%s", e, traceback.format_exc())
        sb.table("compare_jobs").update({
            "status": "failed",
            "error_message": str(e)[:500],
            "completed_at": datetime.now(timezone.utc).isoformat(),
        }).eq("id", job_id).execute()
        raise
