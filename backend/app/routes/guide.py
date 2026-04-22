"""제작가이드 — 대본 초안 생성 API (비동기 job 패턴)."""

import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.auth import get_current_user
from app.services.quota import check_quota
from app.services.queue import enqueue_job
from app.services.storage import _supabase

router = APIRouter()


class GenerateScriptRequest(BaseModel):
    result_id: str


@router.post("/generate-script")
async def generate_script(
    body: GenerateScriptRequest,
    user: dict = Depends(get_current_user),
):
    """대본 생성 job 생성 → Cloud Tasks 큐잉 → 즉시 job_id 반환."""
    # Quota check — script feature
    exceeded = check_quota(user["id"], "script")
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
        # Supabase 연결 오류 시 기본값 유지
        import logging
        logging.warning(f"Failed to fetch user language preference: {e}")
        pass

    # guide_jobs 테이블에 row 생성
    job_id = str(uuid.uuid4())
    sb.table("guide_jobs").insert({
        "id": job_id,
        "user_id": user["id"],
        "status": "queued",
        "result_id": body.result_id,
        "language": lang,
    }).execute()

    # Cloud Tasks 큐에 등록
    enqueue_job("guide", job_id, {
        "user_id": user["id"],
        "language": lang,
    })

    return {"job_id": job_id}
