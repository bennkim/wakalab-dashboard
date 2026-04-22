import uuid
from pathlib import Path

import boto3
import httpx
from botocore.config import Config as BotoConfig
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from supabase import create_client

from app.config import (
    SUPABASE_URL,
    SUPABASE_SERVICE_KEY,
    MAX_FILE_SIZE,
    ALLOWED_EXTENSIONS,
    R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY,
    R2_BUCKET_NAME,
    R2_ENDPOINT,
)
from app.auth import get_current_user
from app.limiter import limiter
from app.services.quota import check_quota, increment_quota
from app.services.queue import enqueue_job
from app.services.video_cache import (
    calculate_video_hash,
    find_existing_analysis,
    is_hash_processing,
    save_video_hash
)
from app.services.url_resolver import (
    is_social_url,
    is_direct_video,
    resolve_video_url,
    UrlResolverError,
)

router = APIRouter()


def get_supabase():
    return create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)


def get_s3_client():
    return boto3.client(
        "s3",
        endpoint_url=R2_ENDPOINT,
        aws_access_key_id=R2_ACCESS_KEY_ID,
        aws_secret_access_key=R2_SECRET_ACCESS_KEY,
        config=BotoConfig(signature_version="s3v4"),
        region_name="auto",
    )


# --- Request / Response models ---

class UploadUrlRequest(BaseModel):
    filename: str
    content_type: str


class UploadUrlResponse(BaseModel):
    upload_url: str
    r2_key: str


class AnalyzeRequest(BaseModel):
    r2_key: str
    filename: str
    file_size_mb: float
    product_name: str | None = None
    product_category: str | None = None
    language: str | None = None


class AnalyzeUrlRequest(BaseModel):
    video_url: str
    product_name: str | None = None
    product_category: str | None = None
    title: str | None = None
    thumbnail_url: str | None = None
    channel_name: str | None = None
    source_url: str | None = None
    posted_at: str | None = None
    language: str | None = None


# --- Endpoints ---

@router.post("/upload-url", response_model=UploadUrlResponse)
@limiter.limit("10/minute")
async def get_upload_url(
    request: Request,
    body: UploadUrlRequest,
    user: dict = Depends(get_current_user),
):
    """Generate a presigned PUT URL for direct R2 upload."""
    ALLOWED_MIME_TYPES = {"video/mp4", "video/quicktime", "video/webm", "video/x-m4v"}

    suffix = Path(body.filename).suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{suffix}'. Allowed: {', '.join(ALLOWED_EXTENSIONS)}",
        )
    if body.content_type not in ALLOWED_MIME_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported content type '{body.content_type}'. Allowed: {', '.join(ALLOWED_MIME_TYPES)}",
        )

    r2_key = f"uploads/{uuid.uuid4()}/{body.filename}"

    s3 = get_s3_client()
    upload_url = s3.generate_presigned_url(
        "put_object",
        Params={
            "Bucket": R2_BUCKET_NAME,
            "Key": r2_key,
            "ContentType": body.content_type,
        },
        ExpiresIn=1800,  # 30 minutes
    )

    return UploadUrlResponse(upload_url=upload_url, r2_key=r2_key)


@router.post("/analyze")
@limiter.limit("10/minute")
async def analyze_video(
    request: Request,
    body: AnalyzeRequest,
    user: dict = Depends(get_current_user),
):
    """Start analysis for a video already uploaded to R2."""
    # Quota check
    exceeded = check_quota(user["id"], "analyze")
    if exceeded:
        raise HTTPException(status_code=403, detail=exceeded)

    suffix = Path(body.filename).suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type '{suffix}'. Allowed: {', '.join(ALLOWED_EXTENSIONS)}",
        )

    if body.file_size_mb > MAX_FILE_SIZE / (1024 * 1024):
        raise HTTPException(status_code=413, detail="File too large. Max 200MB.")

    # Download video from R2 to calculate hash for cache check
    s3 = get_s3_client()
    try:
        video_obj = s3.get_object(Bucket=R2_BUCKET_NAME, Key=body.r2_key)
        video_data = video_obj['Body'].read()
        video_hash = calculate_video_hash(video_data)
        
        # Check for existing completed analysis with same hash
        existing_job_id = find_existing_analysis(video_hash)
        if existing_job_id:
            return {"job_id": existing_job_id, "cached": True}
        
        # Check if same hash is currently being processed
        if is_hash_processing(video_hash):
            raise HTTPException(
                status_code=409, 
                detail="동일한 영상이 현재 분석 진행 중입니다. 잠시 후 다시 시도해주세요."
            )
            
    except Exception as e:
        # If hash calculation fails, proceed with normal analysis
        video_hash = None

    # Increment quota after validation and cache check
    increment_quota(user["id"], "analyze")

    job_id = str(uuid.uuid4())

    # Use language from request body (browser language), fallback to user profile
    supabase = get_supabase()
    lang = body.language
    if not lang:
        lang = "ko"
        try:
            profile = supabase.table("user_profiles").select("preferred_language").eq("user_id", user["id"]).maybe_single().execute()
            if profile and profile.data and profile.data.get("preferred_language"):
                lang = profile.data["preferred_language"]
        except Exception as e:
            import logging
            logging.warning(f"Failed to fetch user language preference in analyze: {e}")
            pass

    # Create job record in Supabase
    job_data = {
        "id": job_id,
        "user_id": user["id"],
        "status": "pending",
        "video_name": body.filename,
        "video_size_mb": round(body.file_size_mb, 2),
        "video_url": body.r2_key,
        "product_name": body.product_name,
        "product_category": body.product_category,
        "language": lang,
    }
    
    # Add video hash if available
    if video_hash:
        job_data["video_hash"] = video_hash
    
    supabase.table("jobs").insert(job_data).execute()

    # Save hash if it wasn't included in initial insert (fallback)
    if video_hash:
        save_video_hash(job_id, video_hash)

    # Cloud Tasks로 분석 작업 큐잉
    enqueue_job("analyze", job_id)

    return {"job_id": job_id}


MAX_URL_FILE_SIZE = 200 * 1024 * 1024  # 200MB

# SSRF 방어: 허용 도메인 화이트리스트
ALLOWED_DOMAINS = {"instagram.com", "tiktok.com", "youtube.com", "youtu.be"}


def _validate_url(url: str) -> bool:
    """URL 도메인이 화이트리스트에 포함되는지 검증."""
    from urllib.parse import urlparse
    host = urlparse(url).hostname or ""
    return any(host.endswith(d) for d in ALLOWED_DOMAINS)


@router.post("/analyze-url")
@limiter.limit("10/minute")
async def analyze_video_url(
    request: Request,
    body: AnalyzeUrlRequest,
    user: dict = Depends(get_current_user),
):
    """Download video from URL, upload to R2, then start analysis."""
    # Quota check
    exceeded = check_quota(user["id"], "analyze")
    if exceeded:
        raise HTTPException(status_code=403, detail=exceeded)

    original_url = body.video_url.strip()
    if not original_url.startswith(("http://", "https://")):
        raise HTTPException(status_code=400, detail="유효한 URL을 입력해주세요.")
    if not _validate_url(original_url):
        raise HTTPException(status_code=400, detail="지원하지 않는 도메인입니다. Instagram, TikTok, YouTube만 지원합니다.")

    # Social media 페이지 URL이면 RapidAPI로 직접 mp4 URL + 메타 추출
    resolved_meta: dict = {}
    if is_social_url(original_url) and not is_direct_video(original_url):
        try:
            resolved = await resolve_video_url(original_url)
            url = resolved["video_url"]
            resolved_meta = resolved
        except UrlResolverError as e:
            raise HTTPException(status_code=400, detail=f"링크 해석 실패: {str(e)}")
        # 채널명이 비어있어도 플랫폼명으로 채워서 "직접 업로드"로 표기되지 않게
        if not resolved_meta.get("channel_name"):
            from urllib.parse import urlparse as _up
            host = (_up(original_url).hostname or "").lower().lstrip("www.")
            if "tiktok" in host:
                resolved_meta["channel_name"] = "TikTok"
            elif "youtube" in host or "youtu.be" in host:
                resolved_meta["channel_name"] = "YouTube"
            elif "instagram" in host or "instagr.am" in host:
                resolved_meta["channel_name"] = "Instagram"
            elif "facebook" in host or "fb.watch" in host:
                resolved_meta["channel_name"] = "Facebook"
    else:
        url = original_url

    # 파일명 결정 — social CDN URL은 쿼리스트링/해시뿐인 경우가 많아 강제로 mp4 부여
    url_path = url.split("?")[0]
    raw_filename = url_path.split("/")[-1] or "video.mp4"
    suffix = Path(raw_filename).suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS:
        # 소셜에서 받은 mp4 스트림은 항상 mp4로 처리
        filename = "video.mp4"
        suffix = ".mp4"
    else:
        filename = raw_filename

    # Download video from URL — CDN(YouTube/TikTok 등) 호환을 위한 견고한 헤더
    DOWNLOAD_HEADERS = {
        "User-Agent": (
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
            "AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/120.0.0.0 Safari/537.36"
        ),
        "Accept": "*/*",
        "Accept-Language": "en-US,en;q=0.9,ko;q=0.8",
        "Range": "bytes=0-",  # 일부 CDN(googlevideo)은 Range 강제
    }
    try:
        async with httpx.AsyncClient(
            follow_redirects=True,
            timeout=httpx.Timeout(300.0, connect=15.0),
            headers=DOWNLOAD_HEADERS,
        ) as client:
            # HEAD 생략 — 많은 CDN signed URL이 HEAD를 거절함
            resp = await client.get(url)
            # 200/206 모두 정상 (Range 사용 시 206)
            if resp.status_code not in (200, 206):
                raise HTTPException(
                    status_code=400,
                    detail=f"영상 다운로드 실패: HTTP {resp.status_code} ({resp.reason_phrase or 'unknown'})",
                )
    except httpx.RequestError as e:
        raise HTTPException(status_code=400, detail=f"영상 다운로드 실패: {type(e).__name__}: {str(e)[:150]}")

    video_bytes = resp.content
    file_size_mb = len(video_bytes) / (1024 * 1024)

    if len(video_bytes) > MAX_URL_FILE_SIZE:
        raise HTTPException(status_code=413, detail="파일이 너무 큽니다. 최대 200MB.")

    # Calculate hash for cache check
    try:
        video_hash = calculate_video_hash(video_bytes)
        
        # Check for existing completed analysis with same hash
        existing_job_id = find_existing_analysis(video_hash)
        if existing_job_id:
            return {"job_id": existing_job_id, "cached": True, "filename": filename, "file_size_mb": round(file_size_mb, 2)}
        
        # Check if same hash is currently being processed
        if is_hash_processing(video_hash):
            raise HTTPException(
                status_code=409, 
                detail="동일한 영상이 현재 분석 진행 중입니다. 잠시 후 다시 시도해주세요."
            )
    except Exception:
        # If hash calculation fails, proceed with normal analysis
        video_hash = None

    # Upload to R2
    r2_key = f"uploads/{uuid.uuid4()}/{filename}"
    s3 = get_s3_client()
    s3.put_object(
        Bucket=R2_BUCKET_NAME,
        Key=r2_key,
        Body=video_bytes,
        ContentType=resp.headers.get("content-type", "video/mp4"),
    )

    # 소셜 썸네일을 R2에 사본으로 — Instagram/TikTok CDN URL은 짧은 만료 + CORS 차단되어 브라우저에서 깨짐
    if resolved_meta.get("thumbnail_url"):
        try:
            ig_headers = {
                "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
                "Referer": "https://www.instagram.com/" if "instagram" in (resolved_meta.get("thumbnail_url") or "") else "",
            }
            async with httpx.AsyncClient(timeout=15.0, follow_redirects=True, headers={k: v for k, v in ig_headers.items() if v}) as tc:
                tresp = await tc.get(resolved_meta["thumbnail_url"])
                if tresp.status_code in (200, 206) and tresp.content:
                    # 확장자 추정
                    ctype = tresp.headers.get("content-type", "image/jpeg")
                    ext = ".jpg"
                    if "png" in ctype:
                        ext = ".png"
                    elif "webp" in ctype:
                        ext = ".webp"
                    thumb_key = f"thumbnails/{uuid.uuid4()}{ext}"
                    s3.put_object(
                        Bucket=R2_BUCKET_NAME,
                        Key=thumb_key,
                        Body=tresp.content,
                        ContentType=ctype,
                        CacheControl="public, max-age=31536000",
                    )
                    # public URL 또는 R2 키 (presigned 등은 다른 곳에서 처리)
                    resolved_meta["thumbnail_url"] = thumb_key
        except Exception:
            # 썸네일 다운로드 실패해도 분석은 진행 — 분석 후 cover_thumbnail이 자동 생성됨
            resolved_meta["thumbnail_url"] = ""

    # Increment quota after successful download
    increment_quota(user["id"], "analyze")

    # Use language from request body (browser language), fallback to user profile
    supabase = get_supabase()
    lang = body.language
    if not lang:
        lang = "ko"
        try:
            profile = supabase.table("user_profiles").select("preferred_language").eq("user_id", user["id"]).maybe_single().execute()
            if profile and profile.data and profile.data.get("preferred_language"):
                lang = profile.data["preferred_language"]
        except Exception as e:
            import logging
            logging.warning(f"Failed to fetch user language preference in analyze-url: {e}")
            pass

    # Create job
    job_id = str(uuid.uuid4())
    job_data = {
        "id": job_id,
        "user_id": user["id"],
        "status": "pending",
        "video_name": filename,
        "video_size_mb": round(file_size_mb, 2),
        "video_url": r2_key,
        "product_name": body.product_name,
        "product_category": body.product_category,
        "language": lang,
    }
    # body 우선 → resolver fallback (소셜 메타 자동 채움)
    title = body.title or resolved_meta.get("title") or None
    thumbnail_url = body.thumbnail_url or resolved_meta.get("thumbnail_url") or None
    channel_name = body.channel_name or resolved_meta.get("channel_name") or None
    source_url = body.source_url or (original_url if resolved_meta else None)
    if title:
        job_data["title"] = title
    if thumbnail_url:
        job_data["thumbnail_url"] = thumbnail_url
    if channel_name:
        job_data["channel_name"] = channel_name
    if source_url:
        job_data["source_url"] = source_url
    if body.posted_at:
        job_data["posted_at"] = body.posted_at
    
    # Add video hash if available
    if video_hash:
        job_data["video_hash"] = video_hash
    
    supabase.table("jobs").insert(job_data).execute()

    # Save hash if it wasn't included in initial insert (fallback)
    if video_hash:
        save_video_hash(job_id, video_hash)

    enqueue_job("analyze", job_id)

    return {"job_id": job_id, "filename": filename, "file_size_mb": round(file_size_mb, 2)}
