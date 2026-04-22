"""
영상 해시 기반 중복 분석 방지 서비스
"""

import hashlib
from typing import Optional, BinaryIO
from supabase import create_client

from app.config import SUPABASE_URL, SUPABASE_SERVICE_KEY


def get_supabase():
    return create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)


def calculate_video_hash(video_data: bytes) -> str:
    """
    영상 데이터의 SHA-256 해시를 계산합니다.
    
    Args:
        video_data: 영상 파일 바이트 데이터
        
    Returns:
        SHA-256 해시 문자열 (hex)
    """
    sha256_hash = hashlib.sha256()
    sha256_hash.update(video_data)
    return sha256_hash.hexdigest()


def calculate_video_hash_from_file(file_obj: BinaryIO) -> str:
    """
    파일 객체로부터 영상 해시를 계산합니다.
    
    Args:
        file_obj: 파일 객체 (읽기 가능)
        
    Returns:
        SHA-256 해시 문자열 (hex)
    """
    sha256_hash = hashlib.sha256()
    
    # 파일을 청크로 읽어서 메모리 효율성 확보
    chunk_size = 8192
    while chunk := file_obj.read(chunk_size):
        sha256_hash.update(chunk)
    
    return sha256_hash.hexdigest()


def find_existing_analysis(video_hash: str) -> Optional[str]:
    """
    동일한 해시를 가진 완료된 분석 작업을 찾습니다.
    
    Args:
        video_hash: 영상 파일의 SHA-256 해시
        
    Returns:
        기존 완료된 job_id 또는 None
    """
    supabase = get_supabase()
    
    try:
        result = supabase.table("jobs").select("id").eq("video_hash", video_hash).eq("status", "completed").limit(1).execute()
        
        if result.data and len(result.data) > 0:
            return result.data[0]["id"]
        
        return None
    except Exception:
        # 해시 기반 캐시는 오류가 있어도 정상 분석 진행해야 함
        return None


def is_hash_processing(video_hash: str) -> bool:
    """
    동일한 해시를 가진 진행 중인 분석 작업이 있는지 확인합니다.
    
    Args:
        video_hash: 영상 파일의 SHA-256 해시
        
    Returns:
        True if 진행 중인 작업 있음, False otherwise
    """
    supabase = get_supabase()
    
    try:
        result = supabase.table("jobs").select("id").eq("video_hash", video_hash).in_("status", ["pending", "processing"]).limit(1).execute()
        
        return bool(result.data and len(result.data) > 0)
    except Exception:
        # 확인 불가시 False 반환하여 정상 진행
        return False


def save_video_hash(job_id: str, video_hash: str) -> None:
    """
    job에 영상 해시를 저장합니다.
    
    Args:
        job_id: 작업 ID
        video_hash: 영상 파일의 SHA-256 해시
    """
    supabase = get_supabase()
    
    try:
        supabase.table("jobs").update({"video_hash": video_hash}).eq("id", job_id).execute()
    except Exception:
        # 해시 저장 실패해도 분석은 계속 진행
        pass