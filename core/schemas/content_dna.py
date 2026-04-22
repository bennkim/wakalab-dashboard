"""ContentDNA 분석 결과 모델."""

from typing import Optional, List, Dict, Any
from uuid import UUID
from datetime import datetime
from pydantic import BaseModel, Field, ConfigDict


class ContentDNA(BaseModel):
    """콘텐츠 DNA 분석 결과."""

    model_config = ConfigDict(from_attributes=True)

    id: Optional[UUID] = None
    result_id: Optional[UUID] = Field(None, description="결과 ID (results 테이블 참조)")
    job_id: Optional[UUID] = Field(None, description="작업 ID")
    organization_id: Optional[UUID] = Field(None, description="조직 ID")
    user_id: Optional[UUID] = Field(None, description="사용자 ID")
    brand_id: Optional[UUID] = Field(None, description="브랜드 ID")
    channel_id: Optional[UUID] = Field(None, description="채널 ID")

    # 분류 축
    category: Optional[str] = Field(None, description="카테고리")
    subcategory: Optional[str] = Field(None, description="서브카테고리")
    platform: Optional[str] = Field(None, description="플랫폼")
    duration: Optional[float] = Field(None, description="영상 길이(초)")

    # 구조 DNA
    block_sequence: List[str] = Field(default_factory=list, description="블록 시퀀스")
    block_count: Optional[int] = Field(None, description="블록 수")
    appeal_distribution: Optional[Dict[str, Any]] = Field(None, description="어필 분포")
    style_distribution: Optional[Dict[str, Any]] = Field(None, description="스타일 분포")

    # 훅 DNA
    hook_type: Optional[str] = Field(None, description="훅 타입")
    hook_strength: Optional[str] = Field(None, description="훅 강도")
    first_3s_dynamics: Optional[float] = Field(None, description="첫 3초 다이내믹스")
    product_first_appear: Optional[float] = Field(None, description="제품 첫 등장 시점")

    # 리듬 DNA
    cut_count: Optional[int] = Field(None, description="컷 수")
    cut_avg_duration: Optional[float] = Field(None, description="평균 컷 길이")
    cut_rhythm: Optional[str] = Field(None, description="컷 리듬")
    dynamics_avg: Optional[float] = Field(None, description="평균 다이내믹스")
    dynamics_std: Optional[float] = Field(None, description="다이내믹스 표준편차")

    # 혼동 변수
    has_person: Optional[bool] = Field(None, description="인물 등장 여부")
    person_role: Optional[str] = Field(None, description="인물 역할")
    face_visible: Optional[bool] = Field(None, description="얼굴 노출 여부")
    voice_type: Optional[str] = Field(None, description="음성 타입")
    bgm_genre: Optional[str] = Field(None, description="BGM 장르")
    has_text_overlay: Optional[bool] = Field(None, description="텍스트 오버레이 여부")
    channel_followers: Optional[int] = Field(None, description="채널 팔로워 수")
    trend_tag: Optional[str] = Field(None, description="트렌드 태그")

    # 성과 (nullable)
    views: Optional[int] = Field(None, description="조회수")
    likes: Optional[int] = Field(None, description="좋아요 수")
    comments_count: Optional[int] = Field(None, description="댓글 수")
    roas: Optional[float] = Field(None, description="ROAS")
    ctr: Optional[float] = Field(None, description="CTR")
    performance_source: Optional[str] = Field(None, description="성과 데이터 출처")
    performance_updated_at: Optional[datetime] = Field(None, description="성과 데이터 업데이트 시간")

    # 메타
    created_at: Optional[datetime] = None


class ContentDNACreate(BaseModel):
    """콘텐츠 DNA 생성 요청."""

    result_id: Optional[UUID] = Field(None, description="결과 ID")
    job_id: Optional[UUID] = Field(None, description="작업 ID")
    organization_id: Optional[UUID] = Field(None, description="조직 ID")
    user_id: Optional[UUID] = Field(None, description="사용자 ID")
    brand_id: Optional[UUID] = Field(None, description="브랜드 ID")
    channel_id: Optional[UUID] = Field(None, description="채널 ID")

    # 분류 축
    category: Optional[str] = Field(None, description="카테고리")
    subcategory: Optional[str] = Field(None, description="서브카테고리")
    platform: Optional[str] = Field(None, description="플랫폼")
    duration: Optional[float] = Field(None, description="영상 길이(초)")

    # 구조 DNA
    block_sequence: List[str] = Field(default_factory=list, description="블록 시퀀스")
    block_count: Optional[int] = Field(None, description="블록 수")
    appeal_distribution: Optional[Dict[str, Any]] = Field(None, description="어필 분포")
    style_distribution: Optional[Dict[str, Any]] = Field(None, description="스타일 분포")

    # 훅 DNA
    hook_type: Optional[str] = Field(None, description="훅 타입")
    hook_strength: Optional[str] = Field(None, description="훅 강도")
    first_3s_dynamics: Optional[float] = Field(None, description="첫 3초 다이내믹스")
    product_first_appear: Optional[float] = Field(None, description="제품 첫 등장 시점")

    # 리듬 DNA
    cut_count: Optional[int] = Field(None, description="컷 수")
    cut_avg_duration: Optional[float] = Field(None, description="평균 컷 길이")
    cut_rhythm: Optional[str] = Field(None, description="컷 리듬")
    dynamics_avg: Optional[float] = Field(None, description="평균 다이내믹스")
    dynamics_std: Optional[float] = Field(None, description="다이내믹스 표준편차")

    # 혼동 변수
    has_person: Optional[bool] = Field(None, description="인물 등장 여부")
    person_role: Optional[str] = Field(None, description="인물 역할")
    face_visible: Optional[bool] = Field(None, description="얼굴 노출 여부")
    voice_type: Optional[str] = Field(None, description="음성 타입")
    bgm_genre: Optional[str] = Field(None, description="BGM 장르")
    has_text_overlay: Optional[bool] = Field(None, description="텍스트 오버레이 여부")
    channel_followers: Optional[int] = Field(None, description="채널 팔로워 수")
    trend_tag: Optional[str] = Field(None, description="트렌드 태그")

    # 성과
    views: Optional[int] = Field(None, description="조회수")
    likes: Optional[int] = Field(None, description="좋아요 수")
    comments_count: Optional[int] = Field(None, description="댓글 수")
    roas: Optional[float] = Field(None, description="ROAS")
    ctr: Optional[float] = Field(None, description="CTR")
    performance_source: Optional[str] = Field(None, description="성과 데이터 출처")
    performance_updated_at: Optional[datetime] = Field(None, description="성과 데이터 업데이트 시간")


class ContentDNAUpdate(BaseModel):
    """콘텐츠 DNA 업데이트 요청."""

    brand_id: Optional[UUID] = Field(None, description="브랜드 ID")
    channel_id: Optional[UUID] = Field(None, description="채널 ID")

    # 분류 축
    category: Optional[str] = Field(None, description="카테고리")
    subcategory: Optional[str] = Field(None, description="서브카테고리")
    platform: Optional[str] = Field(None, description="플랫폼")
    duration: Optional[float] = Field(None, description="영상 길이(초)")

    # 구조 DNA
    block_sequence: Optional[List[str]] = Field(None, description="블록 시퀀스")
    block_count: Optional[int] = Field(None, description="블록 수")
    appeal_distribution: Optional[Dict[str, Any]] = Field(None, description="어필 분포")
    style_distribution: Optional[Dict[str, Any]] = Field(None, description="스타일 분포")

    # 훅 DNA
    hook_type: Optional[str] = Field(None, description="훅 타입")
    hook_strength: Optional[str] = Field(None, description="훅 강도")
    first_3s_dynamics: Optional[float] = Field(None, description="첫 3초 다이내믹스")
    product_first_appear: Optional[float] = Field(None, description="제품 첫 등장 시점")

    # 리듬 DNA
    cut_count: Optional[int] = Field(None, description="컷 수")
    cut_avg_duration: Optional[float] = Field(None, description="평균 컷 길이")
    cut_rhythm: Optional[str] = Field(None, description="컷 리듬")
    dynamics_avg: Optional[float] = Field(None, description="평균 다이내믹스")
    dynamics_std: Optional[float] = Field(None, description="다이내믹스 표준편차")

    # 혼동 변수
    has_person: Optional[bool] = Field(None, description="인물 등장 여부")
    person_role: Optional[str] = Field(None, description="인물 역할")
    face_visible: Optional[bool] = Field(None, description="얼굴 노출 여부")
    voice_type: Optional[str] = Field(None, description="음성 타입")
    bgm_genre: Optional[str] = Field(None, description="BGM 장르")
    has_text_overlay: Optional[bool] = Field(None, description="텍스트 오버레이 여부")
    channel_followers: Optional[int] = Field(None, description="채널 팔로워 수")
    trend_tag: Optional[str] = Field(None, description="트렌드 태그")

    # 성과
    views: Optional[int] = Field(None, description="조회수")
    likes: Optional[int] = Field(None, description="좋아요 수")
    comments_count: Optional[int] = Field(None, description="댓글 수")
    roas: Optional[float] = Field(None, description="ROAS")
    ctr: Optional[float] = Field(None, description="CTR")
    performance_source: Optional[str] = Field(None, description="성과 데이터 출처")
    performance_updated_at: Optional[datetime] = Field(None, description="성과 데이터 업데이트 시간")


__all__ = ["ContentDNA", "ContentDNACreate", "ContentDNAUpdate"]