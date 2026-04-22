"""Internal worker endpoint — Cloud Tasks에서만 호출."""

import logging
import os

import httpx
from fastapi import APIRouter, Request, HTTPException, Query
from pydantic import BaseModel

logger = logging.getLogger(__name__)
router = APIRouter()


class ProcessRequest(BaseModel):
    """Cloud Tasks 워커 요청 바디."""

    job_type: str
    job_id: str
    result_ids: list[str] | None = None
    scenario: str | None = None
    base_result_id: str | None = None
    user_id: str | None = None
    language: str | None = None
    # v2 크로스 분석
    mode: str | None = None
    target_job_id: str | None = None


@router.post("/process")
async def process_job(body: ProcessRequest, request: Request):
    """Cloud Tasks에서 호출되는 워커 엔드포인트."""
    # 인증: X-CloudTasks-TaskName 헤더 또는 internal API key
    task_name = request.headers.get("X-CloudTasks-TaskName")
    auth_header = request.headers.get("Authorization", "")
    internal_key = os.getenv("INTERNAL_API_KEY", "vibemotion-internal-key-2026")
    bearer_token = auth_header.replace("Bearer ", "", 1) if auth_header.startswith("Bearer ") else ""
    is_internal = bool(task_name) or bearer_token == internal_key
    if not is_internal:
        if os.getenv("ENV", "production") == "production":
            raise HTTPException(status_code=403, detail="Internal endpoint")

    try:
        if body.job_type == "analyze":
            from app.worker import run_analysis
            from app.services.storage import _supabase

            job = (
                _supabase()
                .table("jobs")
                .select("video_url, product_name, product_category, source_url")
                .eq("id", body.job_id)
                .single()
                .execute()
            )
            if job.data:
                # source_url이 없으면 파일 업로드 → source_type="upload"
                source_type = None if job.data.get("source_url") else "upload"
                run_analysis(
                    job_id=body.job_id,
                    r2_key=job.data["video_url"],
                    product_name=job.data.get("product_name"),
                    product_category=job.data.get("product_category"),
                    source_type=source_type,
                )

        elif body.job_type == "compare":
            from app.services.compare_worker import run_compare

            run_compare(
                job_id=body.job_id,
                result_ids=body.result_ids or [],
                scenario=body.scenario or "B",
                base_result_id=body.base_result_id,
                user_id=body.user_id or "",
                language=body.language or "ko",
                mode=body.mode,
                target_job_id=body.target_job_id,
            )

        elif body.job_type == "guide":
            from app.services.guide_worker import run_guide

            run_guide(
                job_id=body.job_id,
                user_id=body.user_id or "",
                language=body.language or "ko",
            )

        else:
            logger.warning("Unknown job_type: %s", body.job_type)

        return {"ok": True}

    except Exception as e:
        logger.error(
            "process_job failed: type=%s job_id=%s error=%s",
            body.job_type, body.job_id, str(e),
        )
        # Cloud Tasks는 non-2xx 응답 시 자동 재시도
        raise HTTPException(status_code=500, detail=str(e))


# ─── URL Proxy (한국 서버 IP로 fetch — Vercel 해외 IP WAF 우회용) ──────────────────

WAKAIN_SERVICE_TOKEN = os.getenv("WAKAIN_SERVICE_TOKEN", "")

@router.get("/proxy-url")
async def proxy_url(
    url: str = Query(..., description="Fetch할 URL"),
    token: str = Query("", description="서비스 토큰"),
):
    """Vibemotion에서 한국 WAF가 막은 URL 내용을 WAKAIN 서울 서버로 대신 fetch."""
    if token != WAKAIN_SERVICE_TOKEN or not WAKAIN_SERVICE_TOKEN:
        raise HTTPException(status_code=401, detail="Unauthorized")
    if not url.startswith("http"):
        raise HTTPException(status_code=400, detail="Invalid URL")
    try:
        async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
            res = await client.get(url, headers={
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
                "Accept": "text/html,application/xhtml+xml,*/*;q=0.9",
                "Accept-Language": "ko-KR,ko;q=0.9,en;q=0.8",
                "Referer": url,
            })
        return {"status": res.status_code, "text": res.text[:8000], "content_type": res.headers.get("content-type", "")}
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Fetch 실패: {str(e)}")
