"""Gemini API 유틸리티 — 파일 업로드 및 클라이언트 생성.

여러 Phase에서 동일 영상을 재사용할 수 있도록 업로드 캐싱을 제공한다.
통합된 Gemini 클라이언트 팩토리와 호출 인터페이스를 제공한다.
"""

from __future__ import annotations

import logging
import os
import time
from pathlib import Path

from google import genai
from google.genai import types

logger = logging.getLogger(__name__)

# 업로드된 파일 캐시: {절대경로: (types.File, timestamp)}
_upload_cache: dict[str, tuple[types.File, float]] = {}
_CACHE_TTL = 3600  # 1시간 (Gemini 파일은 48시간 유효)
_CACHE_MAXSIZE = 32  # 최대 캐시 항목 수


def _get_cached(abs_path: str) -> types.File | None:
    if abs_path in _upload_cache:
        cached_file, cached_at = _upload_cache[abs_path]
        if time.time() - cached_at < _CACHE_TTL:
            return cached_file
        del _upload_cache[abs_path]
    return None


def _set_cache(abs_path: str, file: types.File) -> None:
    # maxsize 초과 시 가장 오래된 항목 제거
    if len(_upload_cache) >= _CACHE_MAXSIZE and abs_path not in _upload_cache:
        oldest_key = min(_upload_cache, key=lambda k: _upload_cache[k][1])
        del _upload_cache[oldest_key]
    _upload_cache[abs_path] = (file, time.time())


def _is_vertex_ai() -> bool:
    """Determine whether to use Vertex AI or AI Studio."""
    env = os.environ.get("USE_VERTEX_AI", "").lower()
    if env in ("true", "1", "yes"):
        return True
    if env in ("false", "0", "no"):
        return False
    # Auto-detect: Cloud Run sets K_SERVICE
    if os.environ.get("K_SERVICE"):
        return True
    return False


def get_gemini_client(model: str = "gemini-2.5-flash") -> genai.Client:
    """환경변수에서 API 키 로드 후 클라이언트 반환.
    
    Supports two modes:
      - Vertex AI (default on Cloud Run): uses ADC, no API key needed
      - AI Studio (fallback): uses GEMINI_API_KEY / GEMINI_API_KEY_PRO

    Set USE_VERTEX_AI=true (or run on Cloud Run) to use Vertex AI.
    Set USE_VERTEX_AI=false to force AI Studio mode.
    
    Args:
        model: 모델명 (현재는 클라이언트 생성에 사용되지 않음)
        
    Returns:
        Gemini 클라이언트
    """
    if _is_vertex_ai():
        project = os.environ.get("GCP_PROJECT", "bridge-487513")
        location = os.environ.get("GCP_LOCATION", "asia-northeast3")
        return genai.Client(
            vertexai=True,
            project=project,
            location=location,
        )
    else:
        # AI Studio fallback (local development)
        api_key = (
            os.environ.get("GEMINI_API_KEY_PRO", "")
            or os.environ.get("GEMINI_API_KEY", "")
        )
        if not api_key:
            raise RuntimeError(
                "GEMINI_API_KEY or GEMINI_API_KEY_PRO not set. "
                "Set USE_VERTEX_AI=true for Vertex AI mode."
            )
        return genai.Client(api_key=api_key)


def make_client(api_key: str | None = None) -> genai.Client:
    """Gemini Client 생성.

    api_key가 None이면 환경변수에서 로드 (GEMINI_API_KEY_PRO 우선).
    """
    if api_key is None:
        api_key = os.environ.get("GEMINI_API_KEY_PRO") or os.environ.get("GEMINI_API_KEY", "")
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY not set")
    return genai.Client(api_key=api_key)


def upload_video(
    video_path: str | Path,
    client: genai.Client | None = None,
    api_key: str | None = None,
    poll_interval: float = 5.0,
) -> types.File:
    """영상을 Gemini File API에 업로드하고 처리 완료까지 대기.

    이미 업로드된 파일은 캐시에서 반환한다.

    Args:
        video_path: 영상 파일 경로
        client: Gemini 클라이언트 (None이면 생성)
        api_key: API 키 (client가 None일 때 사용)
        poll_interval: 처리 상태 폴링 간격 (초)

    Returns:
        업로드된 File 객체 (uri, mime_type 포함)
    """
    abs_path = str(Path(video_path).resolve())

    # 캐시 확인
    cached = _get_cached(abs_path)
    if cached is not None:
        logger.info("캐시된 파일 사용: %s → %s", Path(abs_path).name, cached.name)
        return cached

    if client is None:
        client = make_client(api_key)

    logger.info("영상 업로드 중: %s", Path(abs_path).name)
    uploaded = client.files.upload(file=abs_path)

    # 처리 완료 대기 (최대 5분)
    MAX_POLL_ATTEMPTS = 60  # 5초 × 60 = 300초
    poll_count = 0
    while uploaded.state.name == "PROCESSING":
        poll_count += 1
        if poll_count > MAX_POLL_ATTEMPTS:
            raise RuntimeError(
                f"Video upload processing timed out after {MAX_POLL_ATTEMPTS * poll_interval:.0f}s "
                f"(file: {Path(abs_path).name})"
            )
        logger.info("  처리 중... (state=%s, poll=%d/%d)", uploaded.state.name, poll_count, MAX_POLL_ATTEMPTS)
        time.sleep(poll_interval)
        uploaded = client.files.get(name=uploaded.name)

    if uploaded.state.name == "FAILED":
        raise RuntimeError(f"파일 업로드 실패: {uploaded.state}")

    logger.info("업로드 완료: %s (state=%s)", uploaded.name, uploaded.state.name)
    _set_cache(abs_path, uploaded)
    return uploaded


def clear_cache() -> None:
    """업로드 캐시 초기화."""
    _upload_cache.clear()
