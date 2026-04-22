"""P13 Evaluation — 영상 코칭 스키마.

R88: 코칭 전용 6필드. hook/risk/triggers/scene은 각 Phase로 이관 완료.
R96-D: BlockCoaching 추가 — 블록 타입별 맥락 코칭.
"""

from __future__ import annotations

from pydantic import BaseModel, Field


# ── 블록별 세부 평가 ─────────────────────────────────────────────────────


class BlockEvaluation(BaseModel):
    """블록별 세부 평가. 블록 하나에 여러 평가 포인트 가능."""

    block_index: int = 0
    evaluations: list[dict] = Field(
        default_factory=list,
        description="[{point, assessment, suggestion}]",
    )


class BlockCoaching(BaseModel):
    """P13에서 Gemini가 생성하는 블록별 맥락 코칭."""

    block_index: int = 0
    block_type: str = ""
    time_range: list[float] = Field(default_factory=list)
    attention_avg: float = 0.0
    verdict: str = ""  # "good" | "warning" | "needs_work"
    assessment: str = ""  # 현재 상태 평가 (맥락 기반)
    suggestion: str = ""  # 개선 제안 (없으면 빈 문자열)


# ── P13 최종 출력 ─────────────────────────────────────────────────────────


class EvaluationOutput(BaseModel):
    """P13 evaluation 최종 출력. recipe_json.evaluation에 저장.

    R88: 6필드만 유지. hook_analysis/risk_zones/engagement_triggers/scene_evaluations 삭제.
    R96-D: block_coachings 추가, block_evaluations 하위 호환 유지.
    하위 호환: model_config extra="ignore"로 이전 데이터 로드 시 에러 방지.
    """

    model_config = {"extra": "ignore"}

    summary: str = Field(default="", description="종합 평가 요약")
    strengths: list[dict] = Field(
        default_factory=list, description="강점 [{fact, comment}]"
    )
    improvements: list[dict] = Field(
        default_factory=list, description="개선점 [{fact, comment, suggestion}]"
    )
    positioning: dict = Field(
        default_factory=dict, description="포지셔닝 (contrast, unique_angle 등)"
    )
    block_coachings: list[BlockCoaching] = Field(
        default_factory=list, description="블록별 맥락 코칭 (R96)"
    )
    core_persuasion: str = Field(
        default="", description="핵심 설득 한 문장"
    )

    # 하위 호환: 기존 필드 유지
    block_evaluations: list[BlockEvaluation] = Field(
        default_factory=list, description="블록별 세부 평가"
    )
