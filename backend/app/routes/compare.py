"""비교 분석 API — POST /compare (비동기 job 패턴)."""

import logging
import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.auth import get_current_user
from app.services.quota import check_quota
from app.services.queue import enqueue_job
from app.services.storage import _supabase

logger = logging.getLogger(__name__)

router = APIRouter()


class CompareRequest(BaseModel):
    result_ids: list[str]
    # v2: mode / target_job_id
    mode: str | None = None            # "pattern" | "benchmark"
    target_job_id: str | None = None
    # v1 하위호환: 기존 프론트가 보낼 수 있음
    scenario: str | None = None        # "A" (개선=benchmark) | "B" (패턴=pattern)
    base_result_id: str | None = None


def _resolve_mode(body: CompareRequest) -> tuple[str, str | None]:
    """v1 scenario ↔ v2 mode 변환. 반환: (mode, target_job_id)."""
    if body.mode:
        return body.mode, body.target_job_id
    # v1 → v2 매핑: scenario A=개선=benchmark, B=패턴=pattern
    if body.scenario == "A":
        return "benchmark", body.base_result_id
    return "pattern", None


@router.post("/compare")
async def compare_videos(
    body: CompareRequest,
    user: dict = Depends(get_current_user),
):
    """비교 분석 job 생성 → Cloud Tasks 큐잉 → 즉시 job_id 반환."""
    # Validation
    if len(body.result_ids) < 2 or len(body.result_ids) > 3:
        raise HTTPException(status_code=400, detail="2~3개의 영상을 선택해주세요.")

    mode, target_job_id = _resolve_mode(body)

    if mode not in ("pattern", "benchmark"):
        raise HTTPException(status_code=400, detail="mode는 'pattern' 또는 'benchmark'만 가능합니다.")

    if mode == "benchmark" and not target_job_id:
        raise HTTPException(status_code=400, detail="벤치마크 모드에서는 개선 대상 영상(target_job_id)을 선택해주세요.")

    if target_job_id and target_job_id not in body.result_ids:
        raise HTTPException(status_code=400, detail="개선 대상 영상은 비교 대상에 포함되어야 합니다.")

    # Quota check
    exceeded = check_quota(user["id"], "compare")
    if exceeded:
        raise HTTPException(status_code=403, detail=exceeded)

    # Fetch user preferred language
    sb = _supabase()
    lang = "ko"
    try:
        profile = sb.table("user_profiles").select("preferred_language").eq("user_id", user["id"]).maybe_single().execute()
        if profile and profile.data and profile.data.get("preferred_language"):
            lang = profile.data["preferred_language"]
    except Exception as e:
        import logging
        logging.warning(f"Failed to fetch user language preference: {e}")

    # v1 하위호환 scenario 값 유지
    scenario = body.scenario or ("A" if mode == "benchmark" else "B")

    # compare_jobs 테이블에 row 생성
    job_id = str(uuid.uuid4())
    sb.table("compare_jobs").insert({
        "id": job_id,
        "user_id": user["id"],
        "status": "queued",
        "result_ids": body.result_ids,
        "scenario": scenario,
        "base_result_id": body.base_result_id or target_job_id,
        "mode": mode,
        "target_job_id": target_job_id,
        "language": lang,
    }).execute()

    # Cloud Tasks 큐에 등록
    enqueue_job("compare", job_id, {
        "result_ids": body.result_ids,
        "mode": mode,
        "target_job_id": target_job_id,
        "scenario": scenario,
        "base_result_id": body.base_result_id or target_job_id,
        "user_id": user["id"],
        "language": lang,
    })

    return {"job_id": job_id}
