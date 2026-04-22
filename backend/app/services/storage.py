"""Storage helpers: Supabase client + Cloudflare R2 (S3-compatible) client."""

import threading

import boto3
from botocore.config import Config as BotoConfig
from supabase import create_client

from app.config import (
    SUPABASE_URL,
    SUPABASE_SERVICE_KEY,
    R2_ACCESS_KEY_ID,
    R2_SECRET_ACCESS_KEY,
    R2_BUCKET_NAME,
    R2_ENDPOINT,
)

_sb_client = None
_s3_client = None
_lock = threading.Lock()


def _supabase():
    """Supabase 클라이언트 싱글톤."""
    global _sb_client
    if _sb_client is None:
        with _lock:
            if _sb_client is None:
                _sb_client = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)
    return _sb_client


def _s3():
    """S3 클라이언트 싱글톤."""
    global _s3_client
    if _s3_client is None:
        with _lock:
            if _s3_client is None:
                _s3_client = boto3.client(
                    "s3",
                    endpoint_url=R2_ENDPOINT,
                    aws_access_key_id=R2_ACCESS_KEY_ID,
                    aws_secret_access_key=R2_SECRET_ACCESS_KEY,
                    config=BotoConfig(signature_version="s3v4"),
                    region_name="auto",
                )
    return _s3_client
