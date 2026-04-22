"""P14 Audience — 타겟 오디언스 분석 스키마."""

from __future__ import annotations

from pydantic import BaseModel, Field


class AudienceOutput(BaseModel):
    """P14 타겟 오디언스 분석 결과. recipe_json.audience에 저장."""

    model_config = {"extra": "ignore"}

    primary_target: str = Field(
        default="", description="핵심 타겟 한 줄 요약"
    )
    age_range: list[int] = Field(
        default_factory=list, description="추정 연령대 [min, max]"
    )
    gender: str = Field(
        default="", description="all | female | male"
    )
    interests: list[str] = Field(
        default_factory=list, description="관심사 키워드 목록"
    )
    pain_points: list[str] = Field(
        default_factory=list, description="타겟이 가진 고민/문제"
    )
    purchase_triggers: list[str] = Field(
        default_factory=list, description="구매 결정 요인"
    )
    effective_keywords: list[str] = Field(
        default_factory=list, description="이 타겟에게 효과적인 키워드/표현"
    )
    bounce_factors: list[str] = Field(
        default_factory=list, description="이탈 요인 — 타겟이 이탈하는 상황"
    )
    content_summary: str = Field(
        default="", description="콘텐츠 한줄평 — 플랫폼 정보 있으면 플랫폼 적합도 포함"
    )
    evidence: list[str] = Field(
        default_factory=list, description="타겟 추론 근거 (영상 내 데이터 기반)"
    )
