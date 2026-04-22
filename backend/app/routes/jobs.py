import asyncio
import json
import logging

import boto3
from datetime import datetime, timezone
from botocore.config import Config as BotoConfig
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from supabase import create_client

from app.config import (
    SUPABASE_URL,
    SUPABASE_SERVICE_KEY,
    R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY,
    R2_BUCKET_NAME,
    R2_ENDPOINT,
)
from app.auth import get_current_user

logger = logging.getLogger(__name__)

router = APIRouter()


def get_supabase():
    return create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)


def _s3():
    return boto3.client(
        "s3",
        endpoint_url=R2_ENDPOINT,
        aws_access_key_id=R2_ACCESS_KEY_ID,
        aws_secret_access_key=R2_SECRET_ACCESS_KEY,
        config=BotoConfig(signature_version="s3v4"),
        region_name="auto",
    )


@router.get("/jobs")
async def list_jobs(user: dict = Depends(get_current_user)):
    """List jobs for the authenticated user, ordered by created_at desc."""
    supabase = get_supabase()
    response = (
        supabase.table("jobs")
        .select("*")
        .eq("user_id", user["id"])
        .is_("deleted_at", "null")
        .order("created_at", desc=True)
        .limit(50)
        .execute()
    )
    jobs = response.data
    # Convert R2 keys to presigned URLs for thumbnails
    s3 = None
    for job in jobs:
        thumb = job.get("thumbnail_url")
        if thumb and thumb.startswith("thumbnails/"):
            try:
                if s3 is None:
                    s3 = _s3()
                job["thumbnail_url"] = s3.generate_presigned_url(
                    "get_object",
                    Params={"Bucket": R2_BUCKET_NAME, "Key": thumb},
                    ExpiresIn=3600,
                )
            except (boto3.exceptions.Boto3Error, ConnectionError) as e:
                logger.warning(f"Failed to generate presigned URL for thumbnail {thumb}: {e}")
                pass
    return jobs


@router.get("/jobs/{job_id}")
async def get_job(job_id: str, user: dict = Depends(get_current_user)):
    supabase = get_supabase()
    response = supabase.table("jobs").select("*").eq("id", job_id).eq("user_id", user["id"]).single().execute()
    if not response.data:
        raise HTTPException(status_code=404, detail="Job not found")
    job = response.data
    # Convert R2 key to presigned URL for thumbnail
    thumb = job.get("thumbnail_url")
    if thumb and thumb.startswith("thumbnails/"):
        try:
            job["thumbnail_url"] = _s3().generate_presigned_url(
                "get_object",
                Params={"Bucket": R2_BUCKET_NAME, "Key": thumb},
                ExpiresIn=3600,
            )
        except (boto3.exceptions.Boto3Error, ConnectionError) as e:
            logger.warning(f"Failed to generate presigned URL for job thumbnail {thumb}: {e}")
            pass
    return job


@router.get("/results/{job_id}")
async def get_result(job_id: str, user: dict = Depends(get_current_user)):
    supabase = get_supabase()
    # 소유권 확인: job이 해당 유저의 것인지 검증
    job_check = supabase.table("jobs").select("user_id").eq("id", job_id).single().execute()
    if not job_check.data or job_check.data.get("user_id") != user["id"]:
        raise HTTPException(status_code=404, detail="Result not found")

    response = (
        supabase.table("results")
        .select("*")
        .eq("job_id", job_id)
        .order("created_at", desc=True)
        .limit(1)
        .single()
        .execute()
    )
    if not response.data:
        raise HTTPException(status_code=404, detail="Result not found")

    result = response.data

    # Generate presigned video URL from the R2 key stored in jobs.video_url
    job_resp = supabase.table("jobs").select("video_url").eq("id", job_id).single().execute()
    r2_key = job_resp.data.get("video_url") if job_resp.data else None
    if r2_key and r2_key.startswith("uploads/"):
        try:
            result["video_url"] = _s3().generate_presigned_url(
                "get_object",
                Params={"Bucket": R2_BUCKET_NAME, "Key": r2_key},
                ExpiresIn=3600,
            )
        except (boto3.exceptions.Boto3Error, ConnectionError) as e:
            logger.warning(f"Failed to generate presigned URL for video {r2_key}: {e}")
            result["video_url"] = None
    else:
        result["video_url"] = None

    # Generate presigned URLs for thumbnails
    thumb_map = result.get("thumbnails_json")
    if thumb_map and isinstance(thumb_map, dict):
        s3 = _s3()
        thumb_urls = {}
        for cut_key, r2_key in thumb_map.items():
            try:
                thumb_urls[cut_key] = s3.generate_presigned_url(
                    "get_object",
                    Params={"Bucket": R2_BUCKET_NAME, "Key": r2_key},
                    ExpiresIn=3600,
                )
            except (boto3.exceptions.Boto3Error, ConnectionError) as e:
                logger.warning(f"Failed to generate presigned URL for thumbnail {cut_key}: {e}")
                pass
        result["thumbnails"] = thumb_urls
    else:
        result["thumbnails"] = {}

    return result


@router.delete("/jobs/{job_id}")
async def delete_job(job_id: str, user: dict = Depends(get_current_user)):
    """Soft delete a job (set deleted_at timestamp)."""
    supabase = get_supabase()
    # Verify ownership
    job = supabase.table("jobs").select("user_id").eq("id", job_id).single().execute()
    if not job.data or job.data.get("user_id") != user["id"]:
        raise HTTPException(status_code=404, detail="Job not found")
    
    supabase.table("jobs").update({
        "deleted_at": datetime.now(timezone.utc).isoformat()
    }).eq("id", job_id).execute()

    return {"ok": True}


@router.get("/compare-history")
async def list_compare_history(user: dict = Depends(get_current_user)):
    """사용자의 크로스 분석 히스토리 목록."""
    supabase = get_supabase()
    resp = (
        supabase.table("compare_jobs")
        .select("id, status, mode, created_at, result_ids")
        .eq("user_id", user["id"])
        .order("created_at", desc=True)
        .limit(10)
        .execute()
    )
    return resp.data or []


@router.get("/compare-jobs/{job_id}")
async def get_compare_job(job_id: str, user: dict = Depends(get_current_user)):
    """비교 분석 job 상태 + 결과 조회."""
    supabase = get_supabase()
    resp = supabase.table("compare_jobs").select("*").eq("id", job_id).single().execute()
    if not resp.data:
        raise HTTPException(status_code=404, detail="Compare job not found")
    job = resp.data
    if job.get("user_id") != user["id"]:
        raise HTTPException(status_code=404, detail="Compare job not found")
    return job


@router.get("/guide-jobs/{job_id}")
async def get_guide_job(job_id: str, user: dict = Depends(get_current_user)):
    """제작가이드 job 상태 + 결과 조회."""
    supabase = get_supabase()
    resp = supabase.table("guide_jobs").select("*").eq("id", job_id).single().execute()
    if not resp.data:
        raise HTTPException(status_code=404, detail="Guide job not found")
    job = resp.data
    if job.get("user_id") != user["id"]:
        raise HTTPException(status_code=404, detail="Guide job not found")
    return job


@router.get("/jobs/{job_id}/progress")
async def job_progress(job_id: str, token: str | None = None):
    """SSE endpoint: stream pipeline phase progress for a job.

    Auth via ?token= query param (EventSource API doesn't support custom headers).
    """
    if not token:
        raise HTTPException(status_code=401, detail="Authentication required")

    # Verify token and get user
    sb_auth = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)
    try:
        resp = sb_auth.auth.get_user(token)
        if not resp.user:
            raise HTTPException(status_code=401, detail="Invalid token")
        user_id = resp.user.id
    except HTTPException:
        raise
    except (ConnectionError, TimeoutError) as e:
        logger.error(f"Supabase authentication error: {e}")
        raise HTTPException(status_code=401, detail="Authentication failed")

    supabase = get_supabase()

    # Verify job exists and belongs to user
    job = supabase.table("jobs").select("user_id, status").eq("id", job_id).single().execute()
    if not job.data or job.data.get("user_id") != user_id:
        raise HTTPException(status_code=404, detail="Job not found")

    # If already terminal, return final event immediately
    if job.data["status"] in ("completed", "failed"):
        async def done_event():
            yield f"data: {json.dumps({'type': 'done', 'status': job.data['status']})}\n\n"
        return StreamingResponse(done_event(), media_type="text/event-stream")

    sent_ids: set[str] = set()

    async def event_generator():
        while True:
            try:
                logs = (
                    supabase.table("pipeline_logs")
                    .select("id, phase_name, status, duration_ms, error_message, created_at, finished_at")
                    .eq("job_id", job_id)
                    .order("created_at")
                    .execute()
                )
                for log in logs.data:
                    key = f"{log['id']}_{log['status']}"
                    if key not in sent_ids:
                        sent_ids.add(key)
                        yield f"data: {json.dumps({'type': 'phase', **log})}\n\n"

                # Check job completion
                job_check = (
                    supabase.table("jobs")
                    .select("status")
                    .eq("id", job_id)
                    .single()
                    .execute()
                )
                if job_check.data and job_check.data["status"] in ("completed", "failed"):
                    yield f"data: {json.dumps({'type': 'done', 'status': job_check.data['status']})}\n\n"
                    break
            except (ConnectionError, TimeoutError) as e:
                logger.warning(f"Failed to fetch pipeline logs for job {job_id}: {e}")
                pass

            await asyncio.sleep(2)

    return StreamingResponse(event_generator(), media_type="text/event-stream")
