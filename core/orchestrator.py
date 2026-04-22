"""WakaLab V2 Orchestrator — Phase 실행 관리.

의존 관계에 따라 병렬/순차 실행:
병렬①: P1(STT) + P2(SCAN) + P3(EXTRACT)
병렬②: P4(CLASSIFY) + P_HOOK(훅 판단)
순차: P10(SCRIPT) ← P1 + P_HOOK.hook_end_sec
병렬③: P7(PRODUCT) + P_SCENE(씬 맥락 해석)
순차: P12(BUILD) ← 전체 (P6/P11 흡수)
순차: P13(EVALUATE) ← P12
순차: P14(AUDIENCE) ← P13
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import time
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

from core.pipeline import (
    p01_stt,
    p02_scan,
    p03_extract,
    p04_classify,
    p07_product,
    p10_script,
    p12_build,
    p13_evaluate,
    p14_audience,
    p_hook,
    p_scene,
)
from core.schemas.recipe import RecipeJSON, StageUsage, TokenUsage

logger = logging.getLogger(__name__)


def _get_supabase():
    """Supabase client for pipeline_logs. Returns None if env vars missing."""
    url = os.environ.get("SUPABASE_URL", "")
    key = os.environ.get("SUPABASE_SERVICE_KEY", "")
    if url and key:
        from supabase import create_client
        return create_client(url, key)
    return None


@dataclass
class PipelineConfig:
    video_path: str
    output_dir: str
    fps: int = 1
    gemini_api_key: str | None = None
    gemini_api_key_pro: str | None = None
    soniox_api_key: str | None = None
    output_language: str = "ko"
    job_id: str | None = None
    source_type: str | None = None


@dataclass
class PipelineResult:
    recipe: RecipeJSON
    phase_results: dict[str, Any] = field(default_factory=dict)
    phase_times: dict[str, float] = field(default_factory=dict)
    total_time: float = 0.0


async def _run_phase(
    name: str, coro, phase_results: dict, phase_times: dict, phase_usages: dict,
    *, job_id: str | None = None,
) -> Any:
    """Phase 실행 래퍼: 타이밍 기록 + usage 수집 + 에러 핸들링 + pipeline_logs 기록.

    run() 함수가 (result, usage_dict) 튜플을 리턴하면 자동 언패킹.
    """
    logger.info("▶ %s 시작", name)
    t0 = time.perf_counter()

    # ── pipeline_logs INSERT (status=running) ──
    log_id = None
    sb = _get_supabase() if job_id else None
    if sb:
        try:
            row = {
                "job_id": job_id,
                "phase_name": name,
                "status": "running",
            }
            resp = sb.table("pipeline_logs").insert(row).execute()
            if resp.data:
                log_id = resp.data[0]["id"]
        except Exception:
            logger.debug("pipeline_logs INSERT 실패 (non-fatal)", exc_info=True)

    try:
        raw = await coro
        elapsed = round(time.perf_counter() - t0, 2)
        # 튜플 언패킹: (result, usage_dict)
        if isinstance(raw, tuple) and len(raw) == 2 and isinstance(raw[1], dict):
            result, usage = raw
            phase_usages[name] = usage
        else:
            result = raw
            usage = {}
        phase_results[name] = result
        phase_times[name] = elapsed
        logger.info("✔ %s 완료 (%.2fs)", name, elapsed)

        # ── pipeline_logs UPDATE (status=success) ──
        if sb and log_id:
            try:
                model = usage.get("model", "")
                tokens_in = usage.get("input_tokens", 0)
                tokens_out = usage.get("output_tokens", 0)
                pricing = _PRICING.get(model, {"input": 0.0, "output": 0.0})
                cost = (tokens_in * pricing["input"] + tokens_out * pricing["output"]) / 1_000_000
                sb.table("pipeline_logs").update({
                    "status": "success",
                    "finished_at": datetime.now(timezone.utc).isoformat(),
                    "duration_ms": int(elapsed * 1000),
                    "model_used": model or None,
                    "tokens_in": tokens_in,
                    "tokens_out": tokens_out,
                    "cost_usd": round(cost, 6),
                }).eq("id", log_id).execute()
            except Exception:
                logger.debug("pipeline_logs UPDATE(success) 실패 (non-fatal)", exc_info=True)

        return result
    except Exception as exc:
        elapsed = round(time.perf_counter() - t0, 2)
        phase_times[name] = elapsed
        phase_results[name] = None
        logger.exception("✘ %s 실패 (%.2fs)", name, elapsed)

        # ── pipeline_logs UPDATE (status=fail) ──
        if sb and log_id:
            try:
                sb.table("pipeline_logs").update({
                    "status": "fail",
                    "finished_at": datetime.now(timezone.utc).isoformat(),
                    "duration_ms": int(elapsed * 1000),
                    "error_message": str(exc)[:2000],
                }).eq("id", log_id).execute()
            except Exception:
                logger.debug("pipeline_logs UPDATE(fail) 실패 (non-fatal)", exc_info=True)

        return None


def _save_phase_output(output_dir: str, filename: str, data) -> None:
    """Phase 산출물 JSON 저장."""
    if data is None:
        return
    path = Path(output_dir) / filename
    if hasattr(data, "model_dump_json"):
        path.write_text(data.model_dump_json(indent=2), encoding="utf-8")
    elif hasattr(data, "model_dump"):
        path.write_text(
            json.dumps(data.model_dump(), ensure_ascii=False, indent=2),
            encoding="utf-8",
        )
    logger.info("  💾 %s saved", filename)


# ── Token Usage 집계 ──────────────────────────────────────────────────────

# 가격: $/1M tokens
_PRICING = {
    "gemini-2.5-flash": {"input": 0.30, "output": 2.50},
    "gemini-2.5-flash-lite": {"input": 0.10, "output": 0.40},
    "soniox": {"input": 0.0, "output": 0.0},  # 별도 과금
}


def _build_token_usage(phase_usages: dict[str, dict]) -> TokenUsage:
    """phase_usages dict → TokenUsage 객체."""
    stages: dict[str, StageUsage] = {}
    total_input = 0
    total_output = 0
    estimated_cost = 0.0

    for phase_name, usage in phase_usages.items():
        inp = usage.get("input_tokens", 0)
        out = usage.get("output_tokens", 0)
        model = usage.get("model", "")

        stages[phase_name] = StageUsage(
            input_tokens=inp,
            output_tokens=out,
            model=model,
        )
        total_input += inp
        total_output += out

        # 비용 계산
        pricing = _PRICING.get(model, {"input": 0.0, "output": 0.0})
        estimated_cost += inp * pricing["input"] / 1_000_000
        estimated_cost += out * pricing["output"] / 1_000_000

    # Soniox 비용: audio_duration_sec 기반
    stt_usage = phase_usages.get("P1_STT", {})
    audio_sec = stt_usage.get("audio_duration_sec", 0)
    if audio_sec > 0:
        estimated_cost += audio_sec * (0.01 / 30)

    return TokenUsage(
        stages=stages,
        total_input=total_input,
        total_output=total_output,
        estimated_cost_usd=round(estimated_cost, 6),
    )


# ── Phase별 실행 매핑 ─────────────────────────────────────────────────────────

PHASE_MAPPING = {
    "P1_STT": lambda video_path, output_dir, config: p01_stt.run(video_path, output_dir, api_key=config.soniox_api_key),
    "P2_SCAN": lambda video_path, output_dir, config: p02_scan.run(video_path, output_dir, api_key=config.gemini_api_key, output_language=config.output_language),
    "P3_EXTRACT": lambda video_path, output_dir, config: p03_extract.run(video_path, output_dir, config.fps),
    "P4_CLASSIFY": lambda video_path, output_dir, config, input_data: p04_classify.run(
        str(Path(output_dir) / "frames"),
        input_data.get("timestamps", []),
        api_key=config.gemini_api_key,
        output_language=config.output_language,
    ),
    "P7_PRODUCT": lambda video_path, output_dir, config, input_data: p07_product.run(
        video_path, output_dir,
        stt_output=input_data.get("stt_output"),
        scan_output=input_data.get("scan_output"),
        script_output=input_data.get("script_output"),
        api_key=config.gemini_api_key,
        output_language=config.output_language,
    ),
    "P_HOOK": lambda video_path, output_dir, config, input_data: p_hook.run(
        p1_output=input_data.get("p1_output"),
        p3_output=input_data.get("p3_output"),
        p4_output=input_data.get("p4_output"),
        product_name=input_data.get("product_name", "unknown"),
        category=input_data.get("category", "other"),
        api_key=config.gemini_api_key,
        output_language=config.output_language,
    ),
    "P_SCENE": lambda video_path, output_dir, config, input_data: p_scene.run(
        p3_output=input_data.get("p3_output"),
        p4_output=input_data.get("p4_output"),
        p10_output=input_data.get("p10_output"),
        p2_output=input_data.get("p2_output"),
        api_key=config.gemini_api_key,
        output_language=config.output_language,
    ),
    "P10_SCRIPT": lambda video_path, output_dir, config, input_data: p10_script.run(
        output_dir,
        stt_output=input_data.get("stt_output"),
        api_key=config.gemini_api_key,
        output_language=config.output_language,
        hook_end_sec=input_data.get("hook_end_sec"),
    ),
    "P12_BUILD": lambda video_path, output_dir, config, input_data: p12_build.run(
        p3_output=input_data.get("p3_output"),
        p4_output=input_data.get("p4_output"),
        p1_output=input_data.get("p1_output"),
        p2_output=input_data.get("p2_output"),
        p7_output=input_data.get("p7_output"),
        p10_output=input_data.get("p10_output"),
        p_hook_output=input_data.get("p_hook_output"),
        p_scene_output=input_data.get("p_scene_output"),
        output_language=config.output_language,
    ),
    "P13_EVALUATE": lambda video_path, output_dir, config, input_data: p13_evaluate.run(
        input_data.get("recipe"),
        api_key=config.gemini_api_key
    ),
    "P14_AUDIENCE": lambda video_path, output_dir, config, input_data: p14_audience.run(
        input_data.get("recipe"),
        api_key=config.gemini_api_key
    ),
}


async def run_single_phase(phase_name: str, config: PipelineConfig, input_data: dict) -> dict:
    """특정 Phase만 독립 실행.
    
    Args:
        phase_name: 실행할 Phase 이름 (e.g. "P1_STT", "P2_SCAN")
        config: PipelineConfig 객체
        input_data: Phase에 필요한 입력 데이터
        
    Returns:
        dict: {"success": bool, "result": Any, "error": str | None, "usage": dict}
    """
    # dotenv 로드
    load_dotenv()
    
    # 출력 디렉토리 생성
    output_dir = config.output_dir
    Path(output_dir).mkdir(parents=True, exist_ok=True)
    
    # Phase 존재 여부 확인
    if phase_name not in PHASE_MAPPING:
        return {
            "success": False,
            "result": None,
            "error": f"Phase '{phase_name}' not found. Available phases: {list(PHASE_MAPPING.keys())}",
            "usage": {}
        }
    
    # Phase 실행
    phase_results = {}
    phase_times = {}
    phase_usages = {}
    
    try:
        # Phase 함수 가져오기
        phase_func = PHASE_MAPPING[phase_name]
        
        # 파라미터 준비 (Phase에 따라 다른 시그니처)
        if phase_name in ["P1_STT", "P2_SCAN", "P3_EXTRACT"]:
            # 기본 Phase (video_path, output_dir, config만 필요)
            coro = phase_func(config.video_path, output_dir, config)
        else:
            # 의존성이 있는 Phase (input_data 필요)
            coro = phase_func(config.video_path, output_dir, config, input_data)
        
        # Phase 실행
        result = await _run_phase(
            phase_name,
            coro,
            phase_results, 
            phase_times, 
            phase_usages,
            job_id=config.job_id,
        )
        
        # source_type == "upload" 처리 (P2_SCAN)
        if phase_name == "P2_SCAN" and config.source_type == "upload" and result is not None:
            result.meta.platform = "upload"
        
        usage = phase_usages.get(phase_name, {})
        
        return {
            "success": True,
            "result": result,
            "error": None,
            "usage": usage
        }
        
    except Exception as e:
        logger.exception("Phase %s 실행 중 오류", phase_name)
        return {
            "success": False,
            "result": None,
            "error": str(e),
            "usage": {}
        }


def get_available_phases() -> list[str]:
    """사용 가능한 Phase 목록 반환."""
    return list(PHASE_MAPPING.keys())


# ── Pipeline 실행 ─────────────────────────────────────────────────────────


async def run_pipeline(config: PipelineConfig) -> PipelineResult:
    """전체 파이프라인 실행."""
    # dotenv 로드
    load_dotenv()

    logger.info("=" * 60)
    logger.info("Pipeline 시작: %s", config.video_path)
    logger.info("=" * 60)

    t_start = time.perf_counter()
    output_dir = config.output_dir
    Path(output_dir).mkdir(parents=True, exist_ok=True)

    phase_results: dict[str, Any] = {}
    phase_times: dict[str, float] = {}
    phase_usages: dict[str, dict] = {}
    jid = config.job_id

    video_path = config.video_path

    # ── 병렬① : P1(STT) + P2(SCAN) + P3(EXTRACT) ──────────────────────────
    gather_results_1 = await asyncio.gather(
        _run_phase(
            "P1_STT",
            p01_stt.run(video_path, output_dir, api_key=config.soniox_api_key),
            phase_results, phase_times, phase_usages, job_id=jid,
        ),
        _run_phase(
            "P2_SCAN",
            p02_scan.run(video_path, output_dir, api_key=config.gemini_api_key, output_language=config.output_language),
            phase_results, phase_times, phase_usages, job_id=jid,
        ),
        _run_phase(
            "P3_EXTRACT",
            p03_extract.run(video_path, output_dir, config.fps),
            phase_results, phase_times, phase_usages, job_id=jid,
        ),
        return_exceptions=True,
    )
    # Exception을 None으로 변환 (이미 _run_phase에서 에러 핸들링하지만 방어적 처리)
    p1_result = gather_results_1[0] if not isinstance(gather_results_1[0], BaseException) else None
    p2_result = gather_results_1[1] if not isinstance(gather_results_1[1], BaseException) else None
    p3_result = gather_results_1[2] if not isinstance(gather_results_1[2], BaseException) else None

    # ── P3 실패 시 파이프라인 중단 (프레임 없으면 분석 불가) ──────────────
    if p3_result is None:
        logger.error("P3_EXTRACT 실패 — 파이프라인 중단")
        return PipelineResult(
            recipe=None,
            phase_results=phase_results,
            phase_times=phase_times,
            total_time=round(time.perf_counter() - t_start, 2),
        )

    # ── P2 실패 시 파이프라인 중단 (제품 정보 없으면 분석 의미 없음) ──────
    if p2_result is None:
        logger.error("P2_SCAN 실패 — 파이프라인 중단")
        return PipelineResult(
            recipe=None,
            phase_results=phase_results,
            phase_times=phase_times,
            total_time=round(time.perf_counter() - t_start, 2),
        )

    # ── source_type == "upload" → platform 오버라이드 ──────────────────────
    if config.source_type == "upload" and p2_result is not None:
        p2_result.meta.platform = "upload"

    # ── 병렬②: P4(CLASSIFY) + P_HOOK(훅 판단) ──────────────────────────────
    frames_dir = str(Path(output_dir) / "frames")
    timestamps = [f.timestamp for f in p3_result.frames] if p3_result else []

    # ── 병렬②: P4 + P_HOOK + P10 (서로 독립) ──────────────────────────────
    gather_results_2 = await asyncio.gather(
        _run_phase(
            "P4_CLASSIFY",
            p04_classify.run(frames_dir, timestamps, api_key=config.gemini_api_key, output_language=config.output_language),
            phase_results, phase_times, phase_usages, job_id=jid,
        ),
        _run_phase(
            "P_HOOK",
            p_hook.run(
                p1_output=p1_result,
                p3_output=p3_result,
                p4_output=None,
                product_name=p2_result.product.name if p2_result else "unknown",
                category=p2_result.product.category if p2_result else "other",
                api_key=config.gemini_api_key,
                output_language=config.output_language,
            ),
            phase_results, phase_times, phase_usages, job_id=jid,
        ),
        _run_phase(
            "P10_SCRIPT",
            p10_script.run(
                output_dir,
                stt_output=p1_result,
                api_key=config.gemini_api_key,
                output_language=config.output_language,
            ),
            phase_results, phase_times, phase_usages, job_id=jid,
        ),
        return_exceptions=True,
    )
    p4_result = gather_results_2[0] if not isinstance(gather_results_2[0], BaseException) else None
    p_hook_result = gather_results_2[1] if not isinstance(gather_results_2[1], BaseException) else None
    p10_result = gather_results_2[2] if not isinstance(gather_results_2[2], BaseException) else None

    # ── 병렬③: P7(PRODUCT) + P_SCENE(씬 맥락 해석) ──────────────────────────
    gather_results_3 = await asyncio.gather(
        _run_phase(
            "P7_PRODUCT",
            p07_product.run(
                video_path, output_dir,
                stt_output=p1_result, scan_output=p2_result,
                script_output=p10_result,
                api_key=config.gemini_api_key,
                output_language=config.output_language,
            ),
            phase_results, phase_times, phase_usages, job_id=jid,
        ),
        _run_phase(
            "P_SCENE",
            p_scene.run(
                p3_output=p3_result,
                p4_output=p4_result,
                p10_output=p10_result,
                p2_output=p2_result,
                api_key=config.gemini_api_key,
                output_language=config.output_language,
            ),
            phase_results, phase_times, phase_usages, job_id=jid,
        ),
        return_exceptions=True,
    )
    p7_result = gather_results_3[0] if not isinstance(gather_results_3[0], BaseException) else None
    p_scene_result = gather_results_3[1] if not isinstance(gather_results_3[1], BaseException) else None

    # ── 순차 : P12(BUILD) → RecipeJSON (P6+P11 흡수) ───────────────────────
    recipe = await _run_phase(
        "P12_BUILD",
        p12_build.run(
            p3_output=p3_result,
            p4_output=p4_result,
            p1_output=p1_result,
            p2_output=p2_result,
            p7_output=p7_result,
            p10_output=p10_result,
            p_hook_output=p_hook_result,
            p_scene_output=p_scene_result,
            output_language=config.output_language,
        ),
        phase_results, phase_times, phase_usages, job_id=jid,
    )

    # ── 순차 : P13(EVALUATE) ← P12 ────────────────────────────────────────
    if recipe:
        eval_result = await _run_phase(
            "P13_EVALUATE",
            p13_evaluate.run(recipe, api_key=config.gemini_api_key),
            phase_results, phase_times, phase_usages, job_id=jid,
        )
        if eval_result:
            recipe.evaluation = eval_result
    else:
        logger.warning("P12 실패 → P13 건너뜀")
        phase_results["P13_EVALUATE"] = None

    # ── 순차 : P14(AUDIENCE) ← P13 ────────────────────────────────────────
    if recipe:
        audience_result = await _run_phase(
            "P14_AUDIENCE",
            p14_audience.run(recipe, api_key=config.gemini_api_key),
            phase_results, phase_times, phase_usages, job_id=jid,
        )
        if audience_result:
            recipe.audience = audience_result
    else:
        logger.warning("P12 실패 → P14 건너뜀")
        phase_results["P14_AUDIENCE"] = None

    # ── Token Usage 집계 ───────────────────────────────────────────────────
    if recipe:
        token_usage = _build_token_usage(phase_usages)
        recipe.pipeline.token_usage = token_usage
        logger.info(
            "Token usage: input=%d, output=%d, cost=$%.4f",
            token_usage.total_input, token_usage.total_output, token_usage.estimated_cost_usd,
        )

    # RecipeJSON 저장
    if recipe:
        recipe_path = Path(output_dir) / "recipe.json"
        recipe_path.write_text(recipe.model_dump_json(indent=2), encoding="utf-8")
        logger.info("Recipe saved → %s", recipe_path)

    # ── 프레임 디렉토리 정리 ──
    frames_dir = Path(output_dir) / "frames"
    if frames_dir.exists():
        import shutil
        try:
            shutil.rmtree(frames_dir)
            logger.info("Cleaned up frames directory: %s", frames_dir)
        except OSError as e:
            logger.warning("Failed to cleanup frames: %s", e)

    total_time = round(time.perf_counter() - t_start, 2)

    logger.info("=" * 60)
    logger.info("Pipeline 완료: %.2fs", total_time)
    for name, elapsed in phase_times.items():
        logger.info("  %s: %.2fs", name, elapsed)
    logger.info("=" * 60)

    return PipelineResult(
        recipe=recipe,
        phase_results=phase_results,
        phase_times=phase_times,
        total_time=total_time,
    )
