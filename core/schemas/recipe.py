"""WakaLab V2 RecipeJSON — 최종 recipe_json 스키마 (3축 구조)."""

from __future__ import annotations

from datetime import datetime

from pydantic import BaseModel, Field

from core.schemas.audience import AudienceOutput
from core.schemas.evaluation import EvaluationOutput
from core.schemas.enums import (
    AttentionArc,
    Category,
    CutRhythm,
    EnergyProfile,
    FaceExposure,
    HumanPresenceType,
    Platform,
    ShotType,
    TempoLevel,
    TextUsage,
    VisualForm,
    VoiceType,
)
from core.schemas.pipeline import ClaimGroup, ProductClaim, TextStrategy


# ── Hook Facts (R80) ──────────────────────────────────────────────────────


class HookFacts(BaseModel):
    has_narration: bool
    script_hook_type: str | None = None
    visual_hook_type: str | None = None

    # P_HOOK 결과 필드
    hook_end_sec: float | None = None
    hook_summary: str = ""
    hook_promise: str = ""
    weakness: str | None = None

    # 대본 팩트 (나레이션 있을 때만)
    first_sentence_length: int | None = None
    first_block_end_sec: float | None = None
    first_block_text: str | None = None
    alpha_emotion: str | None = None
    alpha_structure: str | None = None
    alpha_connection: str | None = None

    # 영상 팩트
    has_text_at_0s: bool = False
    has_person_at_0s: bool = False
    has_product_at_0s: bool = False
    shot_type_at_0s: str | None = None
    text_content_at_0s: str | None = None
    text_position_at_0s: str | None = None
    blank_start: bool = False

    # 에너지 팩트
    first_frame_edge_diff: float = 0.0
    first_3s_visual_energy_avg: float = 0.0
    overall_visual_energy_avg: float = 0.0
    first_3s_vs_overall_ratio: float = 0.0
    scene_cuts_in_first_3s: int = 0

    # 훅→본문 일관성
    hook_to_body_consistency: bool | None = None

    # P_HOOK 강화 결과
    text_strategies: list[TextStrategy] = Field(default_factory=list, description="훅 구간 텍스트 전략")
    visual_appeal: str | None = None
    hook_verdict: str = "unknown"
    hook_verdict_reason: str = ""


# ── Summary ───────────────────────────────────────────────────────────────


class RecipeSummary(BaseModel):
    strategy: str = Field(description="핵심 전략 1~2문장 요약 (P12 생성)")


# ── Product (제품 축) ─────────────────────────────────────────────────────


class RecipeBlockAnalysis(BaseModel):
    block_index: int = Field(default=0, description="P10 블록 인덱스")
    time_range: list[float] = Field(default_factory=lambda: [0, 0], description="[시작, 종료]")
    visual_emphasis: str = Field(default="", description="영상이 강조하는 것")
    script_visual_relation: str = Field(default="", description="대본↔영상 관계")
    claims: list[ProductClaim] = Field(default_factory=list, description="이 구간의 소구 포인트")


class RecipeProduct(BaseModel):
    category: Category = Field(description="대분류")
    category_ko: str = Field(description="대분류 한글명")
    sub_category: str = Field(description="소분류")
    sub_category_ko: str = Field(description="소분류 한글명")
    name: str | None = Field(default=None, description="제품명")
    brand: str | None = Field(default=None, description="브랜드")
    multi_product: bool = Field(default=False, description="복수 제품 여부")
    is_marketing_video: bool = Field(default=True, description="마케팅 영상 여부")
    block_analyses: list[RecipeBlockAnalysis] = Field(default_factory=list, description="블록별 영상 강조 분석 (P7)")
    claim_groups: list[ClaimGroup] = Field(default_factory=list, description="소구 그룹 (P7)")
    purchase_reasons: list[str] = Field(default_factory=list, description="제품 구매 이유 (P7)")
    core_selling_point: str = Field(default="", description="핵심 셀링 포인트 (P7)")


# ── Script (대본 축) ──────────────────────────────────────────────────────


class RecipeBlock(BaseModel):
    text: str = Field(description="블록 전체 텍스트")
    time_range: list[float] = Field(description="[시작, 종료]")
    summary: str = Field(default="", description="블록 내용 요약")
    persuasion_role: str = Field(default="", description="설득 역할")
    technique: str = Field(default="", description="화법/기법")
    segment_indices: list[int] = Field(default_factory=list, description="STT segment 인덱스")
    word_indices: list[int] = Field(default_factory=list, description="STT word 인덱스")
    matched_scenes: list[int] = Field(default_factory=list, description="매칭 씬 ID (P11)")
    dropoff_risk: str | None = Field(default=None, description="이탈 위험 (P12)")
    block_type: str = Field(default="", description="Block type (9 types)")
    alpha_emotion: str | None = Field(default=None, description="Alpha emotion technique")
    alpha_structure: str | None = Field(default=None, description="Alpha structure technique")
    alpha_connection: str | None = Field(default=None, description="Alpha connection technique")
    position_slot: str | None = Field(default=None, description="hook/early/middle/late/close")
    hook_zone: bool = Field(default=False, description="훅 구간 여부")


class RecipeScript(BaseModel):
    blocks: list[RecipeBlock] = Field(default_factory=list, description="대본 블록 목록")
    flow_order: list[str] = Field(default_factory=list, description="블록별 block_type 순서")
    alpha_summary: dict = Field(default_factory=dict, description="전체 alpha 빈도 집계")


# ── Visual (영상 축) ──────────────────────────────────────────────────────


class RecipeVisualForm(BaseModel):
    form: VisualForm = Field(description="소구형태")
    method: str = Field(description="세부 방식")
    target: str = Field(description="대상/내용")


class RecipeProduction(BaseModel):
    dominant_shot_type: ShotType = Field(description="지배적 샷 타입")
    text_usage: TextUsage = Field(description="텍스트 사용량")


class RecipeScene(BaseModel):
    scene_id: int = Field(description="씬 인덱스")
    time_range: list[float] = Field(description="[시작, 종료]")
    duration: float = Field(description="씬 길이 (초)")
    style: str | None = Field(default=None, description="영상 스타일 (P_SCENE)")
    style_sub: str | None = Field(default=None, description="스타일 하위 (P_SCENE)")
    role: str | None = Field(default=None, description="씬 역할 (P_SCENE)")
    visual_forms: list[RecipeVisualForm] = Field(default_factory=list, description="소구형태 (P_SCENE)")
    production: RecipeProduction = Field(description="연출 집계 (P6)")
    description: str | None = Field(default=None, description="씬 설명 (P_SCENE)")
    matched_blocks: list[str] = Field(default_factory=list, description="매칭 블록 유형 (P11)")
    dropoff_risk: str | None = Field(default=None, description="이탈 위험 (P12)")
    transition_intent: str | None = Field(default=None, description="이전 씬에서 전환 이유 (P_SCENE)")


class RecipeAttentionPoint(BaseModel):
    t: float = Field(description="시간 (초)")
    score: int = Field(description="어텐션 점수 (0~100)")


class RecipeAttentionCurve(BaseModel):
    points: list[RecipeAttentionPoint] = Field(description="어텐션 곡선 포인트")
    peak_timestamps: list[float] = Field(default_factory=list, description="피크 타임스탬프")
    avg: int = Field(default=0, description="평균 어텐션 점수")


class RecipeRhythm(BaseModel):
    cut_rhythm: CutRhythm = Field(description="컷 리듬")
    attention_arc: AttentionArc = Field(description="어텐션 아크")
    tempo_level: TempoLevel = Field(description="템포 레벨")
    total_cuts: int = Field(description="총 컷 수")
    avg_cut_duration: float = Field(description="평균 컷 길이 (초)")
    attention_curve: RecipeAttentionCurve = Field(description="어텐션 곡선")


class RecipeVisual(BaseModel):
    scenes: list[RecipeScene] = Field(default_factory=list, description="씬 목록")
    style_distribution: dict[str, float] = Field(
        default_factory=dict, description="스타일 분포 (P11)"
    )
    style_primary: str | None = Field(default=None, description="1위 스타일 (P11)")
    style_secondary: str | None = Field(default=None, description="2위 스타일 (P11)")
    rhythm: RecipeRhythm | None = Field(default=None, description="리듬 정보 (P5)")


# ── Meta ──────────────────────────────────────────────────────────────────


class MetaHumanPresence(BaseModel):
    has_face: bool = Field(description="얼굴 노출 여부")
    type: HumanPresenceType = Field(description="출연 유형")
    face_exposure: FaceExposure = Field(description="얼굴 노출 정도")
    face_exposure_pct: int = Field(default=0, description="얼굴 노출 비율 (0~100)")


class MetaMusic(BaseModel):
    present: bool = Field(description="음악 유무")
    genre: str | None = Field(default=None, description="음악 장르")
    energy_profile: EnergyProfile | None = Field(default=None, description="에너지 프로파일")


class MetaVoice(BaseModel):
    type: VoiceType = Field(description="음성 유형")
    tone: str | None = Field(default=None, description="음성 톤")


class MetaSfx(BaseModel):
    used: bool = Field(description="효과음 사용 여부")
    types: list[str] = Field(default_factory=list, description="효과음 종류")


class MetaAudio(BaseModel):
    music: MetaMusic
    voice: MetaVoice
    sfx: MetaSfx


class RecipeMeta(BaseModel):
    platform: Platform = Field(description="플랫폼")
    duration: float = Field(description="영상 길이 (초)")
    aspect_ratio: str = Field(description="화면 비율")
    target_audience: str = Field(description="타겟 오디언스")
    product_exposure_pct: int = Field(description="제품 노출 비율 (%)")
    product_first_appear: float = Field(description="제품 첫 등장 시간 (초)")
    human_presence: MetaHumanPresence = Field(description="출연자 정보")
    audio: MetaAudio = Field(description="오디오 정보")
    output_language: str = Field(default="ko", description="분석 결과 출력 언어")
    video_language: str | None = Field(default=None, description="STT가 감지한 원본 언어")


# ── Token Usage ───────────────────────────────────────────────────────────


class StageUsage(BaseModel):
    input_tokens: int = 0
    output_tokens: int = 0
    model: str = ""


class TokenUsage(BaseModel):
    stages: dict[str, StageUsage] = Field(default_factory=dict)
    total_input: int = 0
    total_output: int = 0
    estimated_cost_usd: float = 0.0


# ── Pipeline Info ─────────────────────────────────────────────────────────


class PipelineInfo(BaseModel):
    schema_version: str = Field(default="3.0", description="스키마 버전")
    analyzed_at: datetime | None = Field(default=None, description="분석 시각")
    model_versions: dict[str, str] = Field(
        default_factory=dict, description="Phase별 모델 버전"
    )
    token_usage: TokenUsage | None = None


# ── Identity (P2 SCAN에서 추출) ───────────────────────────────────────────


class RecipeIdentity(BaseModel):
    """제품/영상 정체성 — P02 SCAN 결과 요약."""

    category: Category = Field(description="대분류")
    category_ko: str = Field(description="대분류 한글명")
    sub_category: str = Field(description="소분류")
    sub_category_ko: str = Field(description="소분류 한글명")
    name: str | None = Field(default=None, description="제품명")
    brand: str | None = Field(default=None, description="브랜드")
    is_marketing_video: bool = Field(default=True, description="마케팅 영상 여부")
    platform: Platform = Field(description="플랫폼")
    target_audience: str = Field(description="타겟 오디언스")


# ── Style (P11 MERGE에서 추출) ────────────────────────────────────────────


class RecipeStyleInfo(BaseModel):
    """영상 스타일 요약 — P11 MERGE 결과."""

    primary: str | None = Field(default=None, description="1위 스타일")
    secondary: str | None = Field(default=None, description="2위 스타일")
    distribution: dict[str, float] = Field(
        default_factory=dict, description="스타일 분포 {style: ratio}"
    )


# ── RecipeJSON (최종) ─────────────────────────────────────────────────────


class RecipeJSON(BaseModel):
    """WakaLab V2 최종 레시피 스키마. 3축(제품·대본·영상) + engagement + meta."""

    schema_version: str = Field(default="3.0", description="스키마 버전")
    summary: RecipeSummary = Field(description="핵심 전략 요약")
    identity: RecipeIdentity = Field(description="제품/영상 정체성 (P2)")
    style: RecipeStyleInfo = Field(description="영상 스타일 요약 (P11)")
    scenes: list[RecipeScene] = Field(default_factory=list, description="씬 목록 (P6 + P11)")
    product: RecipeProduct = Field(description="제품 축 (P2 + P7)")
    script: RecipeScript = Field(description="대본 축 (P10 + P12)")
    visual: RecipeVisual = Field(description="영상 축 (P6 + P_SCENE + P11)")
    engagement: dict | None = Field(default=None, description="인게이지먼트 — 향후 구현 예정")
    meta: RecipeMeta = Field(description="영상 메타 (P2)")
    risk_zones: list[dict] = Field(default_factory=list, description="어텐션 급감 구간 (time_range, drop_from, drop_to, drop_pct, block_type)")
    hook_analysis: HookFacts | None = Field(default=None, description="훅 분석 팩트 (P12)")
    evaluation: EvaluationOutput | None = Field(
        default=None, description="영상 코칭 평가 (P13)"
    )
    audience: AudienceOutput | None = Field(
        default=None, description="타겟 오디언스 분석 (P14)"
    )
    pipeline: PipelineInfo = Field(
        default_factory=PipelineInfo, description="파이프라인 정보"
    )
