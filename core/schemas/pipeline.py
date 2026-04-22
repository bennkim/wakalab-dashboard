"""WakaLab V2 Pipeline 스키마 — 각 Phase의 입출력 모델."""

from __future__ import annotations

from pydantic import BaseModel, Field, field_validator

from core.schemas.enums import (
    AttentionArc,
    Category,
    CutRhythm,
    EnergyProfile,
    FaceExposure,
    HookStrength,
    HumanPresenceType,
    NarrationType,
    Platform,
    RiskLevel,
    ShotType,
    TempoLevel,
    TextUsage,
    VisualForm,
    VoiceType,
)


# ── P1: STT ───────────────────────────────────────────────────────────────


class STTWord(BaseModel):
    text: str = Field(description="단어 텍스트")
    start: float = Field(description="시작 시간 (초)")
    end: float = Field(description="종료 시간 (초)")


class STTSegment(BaseModel):
    start: float = Field(description="시작 시간 (초)")
    end: float = Field(description="종료 시간 (초)")
    text: str = Field(description="음성 텍스트")


class STTOutput(BaseModel):
    narration_type: NarrationType = Field(description="나레이션 유형")
    segments: list[STTSegment] = Field(description="타임스탬프 세그먼트")
    words: list[STTWord] = Field(default_factory=list, description="word-level 타임스탬프")
    full_text: str = Field(description="전체 텍스트")
    total_speech_sec: float = Field(description="총 발화 시간 (초)")


# ── P2: SCAN ──────────────────────────────────────────────────────────────


class ProductInfo(BaseModel):
    category: Category = Field(description="대분류")
    category_ko: str = Field(description="대분류 한글명")
    sub_category: str = Field(description="소분류")
    sub_category_ko: str = Field(description="소분류 한글명")
    name: str | None = Field(default=None, description="제품명")
    brand: str | None = Field(default=None, description="브랜드")
    multi_product: bool = Field(default=False, description="복수 제품 여부")


class HumanPresence(BaseModel):
    has_face: bool = Field(description="얼굴 노출 여부")
    type: HumanPresenceType = Field(description="출연 유형")
    face_exposure: FaceExposure = Field(description="얼굴 노출 정도")
    face_exposure_pct: int = Field(default=0, description="얼굴 노출 비율 (0~100)")


class ScanMeta(BaseModel):
    platform: Platform = Field(description="플랫폼")
    duration: float = Field(description="영상 길이 (초)")
    aspect_ratio: str = Field(description="화면 비율")
    target_audience: str = Field(description="타겟 오디언스")
    product_exposure_pct: int = Field(description="제품 노출 비율 (%)")
    product_first_appear: float = Field(description="제품 첫 등장 시간 (초)")
    human_presence: HumanPresence = Field(description="출연자 정보")


class ScanMusic(BaseModel):
    present: bool = Field(description="음악 유무")
    genre: str | None = Field(default=None, description="음악 장르")
    energy_profile: EnergyProfile | None = Field(default=None, description="에너지 프로파일")


class ScanVoice(BaseModel):
    type: VoiceType = Field(description="음성 유형")
    tone: str | None = Field(default=None, description="음성 톤")


class ScanSfx(BaseModel):
    used: bool = Field(description="효과음 사용 여부")
    types: list[str] = Field(default_factory=list, description="효과음 종류")


class ScanAudio(BaseModel):
    music: ScanMusic
    voice: ScanVoice
    sfx: ScanSfx


class ScanOutput(BaseModel):
    product: ProductInfo = Field(description="제품 정보")
    is_marketing_video: bool = Field(description="마케팅 영상 여부")
    category_confidence: float = Field(description="카테고리 신뢰도 (0~1)")
    meta: ScanMeta = Field(description="영상 메타 정보")
    audio: ScanAudio = Field(description="오디오 정보")
    reasoning: str = Field(description="분류 근거 (한글)")


# ── P3: EXTRACT ───────────────────────────────────────────────────────────


class ExtractFrame(BaseModel):
    timestamp: float = Field(description="프레임 시간 (초)")
    brightness: float = Field(description="밝기 (HSV V 채널 평균)")
    saturation: float = Field(description="채도 (HSV S 채널 평균)")
    edge_diff: float = Field(description="에지 차이 (Sobel 16x16)")
    color_diff: float = Field(description="색상 차이 (RGB 히스토그램)")


class ExtractOutput(BaseModel):
    frames: list[ExtractFrame] = Field(description="프레임별 정량 데이터")
    scene_boundaries: list[list[float]] = Field(description="씬 경계 [[start, end], ...]")
    total_frames: int = Field(description="총 프레임 수")
    fps: int = Field(description="초당 프레임 수")
    # P5에서 흡수된 temporal 필드
    attention_curve: AttentionCurve | None = Field(default=None, description="어텐션 곡선")
    cut_rhythm_detail: CutRhythmDetail | None = Field(default=None, description="컷 리듬 상세")
    tempo_level: TempoLevel | None = Field(default=None, description="템포 레벨")
    attention_arc: AttentionArc | None = Field(default=None, description="어텐션 아크")


# ── P4: CLASSIFY ──────────────────────────────────────────────────────────


class FrameText(BaseModel):
    """프레임 내 개별 텍스트 요소."""
    content: str = Field(description="텍스트 내용 (그대로 추출)")
    position: str = Field(default="center", description="top / center / bottom")
    size: str = Field(default="medium", description="large / medium / small")
    emphasis: str | None = Field(default=None, description="bold, color, outline 등 (없으면 null)")


class ClassifyFrame(BaseModel):
    timestamp: float = Field(description="프레임 시간 (초)")
    shot_type: ShotType = Field(default=ShotType.UNKNOWN, description="샷 타입")
    has_product: bool = Field(default=False, description="제품 노출 여부")
    has_person: bool = Field(default=False, description="인물 노출 여부")
    description: str = Field(default="", description="프레임 내용 설명 (1문장, 한국어)")
    # 기존 (하위 호환 유지)
    text_content: str | None = Field(default=None, description="[레거시] 첫 번째 텍스트 또는 전체 병합")
    text_position: str | None = Field(default=None, description="[레거시] 대표 위치")
    # 신규
    texts: list[FrameText] = Field(default_factory=list, description="프레임 내 모든 텍스트 요소")


class ClassifyOutput(BaseModel):
    frames: list[ClassifyFrame] = Field(description="프레임별 정성 분류 결과")


# ── P5: TEMPORAL ──────────────────────────────────────────────────────────


class AttentionPoint(BaseModel):
    t: float = Field(description="시간 (초)")
    score: int = Field(description="어텐션 점수 (0~100)")


class AttentionCurve(BaseModel):
    points: list[AttentionPoint] = Field(description="어텐션 곡선 포인트")
    peak_timestamps: list[float] = Field(description="피크 타임스탬프")
    avg: int = Field(description="평균 어텐션 점수")


class CutRhythmDetail(BaseModel):
    intervals: list[float] = Field(description="컷 간격 (초)")
    pattern: CutRhythm = Field(description="컷 리듬 패턴")
    density_timeline: list[float] = Field(default_factory=list, description="3초 슬라이딩 윈도우 밀도")


class TemporalOutput(BaseModel):
    attention_curve: AttentionCurve = Field(description="어텐션 곡선")
    attention_arc: AttentionArc = Field(description="어텐션 아크")
    cut_rhythm: CutRhythmDetail = Field(description="컷 리듬 상세")
    total_cuts: int = Field(description="총 컷 수")
    avg_cut_duration: float = Field(description="평균 컷 길이 (초)")
    tempo_level: TempoLevel = Field(description="템포 레벨")


# ── P6: SCENE ─────────────────────────────────────────────────────────────


class SceneProduction(BaseModel):
    dominant_shot_type: ShotType = Field(description="지배적 샷 타입")
    text_usage: TextUsage = Field(description="텍스트 사용량")


class SceneOutput(BaseModel):
    """P6 씬 집계 출력. style/role/visual_forms/description은 P_SCENE에서 채워지며 초기 null."""

    scene_id: int = Field(description="씬 인덱스")
    time_range: list[float] = Field(description="[시작, 종료]")
    duration: float = Field(description="씬 길이 (초)")
    frame_count: int = Field(description="씬 내 프레임 수")
    production: SceneProduction = Field(description="연출 집계")
    style: str | None = Field(default=None, description="영상 스타일 (P_SCENE에서 채움)")
    style_sub: str | None = Field(default=None, description="스타일 하위 (P_SCENE에서 채움)")
    role: str | None = Field(default=None, description="씬 역할 (P_SCENE에서 채움)")
    visual_forms: list[dict] = Field(default_factory=list, description="소구형태 (P_SCENE에서 채움)")
    description: str | None = Field(default=None, description="씬 설명 (P_SCENE에서 채움)")


class P6Output(BaseModel):
    scenes: list[SceneOutput] = Field(description="씬별 집계 결과")


# ── P7: PRODUCT ───────────────────────────────────────────────────────────


# ProductClaim 허용 값 (P07 프롬프트와 일치)
CLAIM_TYPE_VALUES = ("composition", "function", "experience", "trust", "value", "comparison", "emotion")
CLAIM_LEVEL_VALUES = ("category", "product", "proof", "offer", "urgency")
APPEAL_DIRECTION_VALUES = ("advantage", "differentiation", "risk_removal", "authority", "specific_result", "experience", "urgency_trigger", "value_deal", "spec", "social_validation")
OBJECTIVITY_VALUES = ("fact", "function", "experience")
STRATEGY_VALUES = ("experience_shift", "loss_aversion", "info_preempt", "social_evidence", "price_anchor")


class ProductClaim(BaseModel):
    """소구 포인트 모델"""
    type: str = Field(description="소구 타입 (composition/function/experience/trust/value/comparison/emotion)")
    text: str = Field(default="", description="소구 내용")
    confidence: float = Field(default=1.0, description="신뢰도 (0~1)")
    # P7 프롬프트 확장 필드 (Gemini 응답 호환)
    sub_type: str | None = Field(default=None, description="세부 소구 타입")
    claim: str | None = Field(default=None, description="소구 주장 (text 대체)")
    evidence: str | None = Field(default=None, description="근거/증거")
    objectivity: str | None = Field(default=None, description="fact/function/experience")
    strategy: str | None = Field(default=None, description="설득 전략")
    level: str | None = Field(default=None, description="소구 구체성")
    appeal_direction: str | None = Field(default=None, description="소구 프레이밍")

    @field_validator("type", mode="before")
    @classmethod
    def validate_type(cls, v):
        if isinstance(v, str) and v.lower() in CLAIM_TYPE_VALUES:
            return v.lower()
        return v  # type은 필수라 None 불가 — 원본 유지하되 DB에서 분석 가능

    @field_validator("level", "objectivity", "strategy", "appeal_direction", mode="before")
    @classmethod
    def validate_enum_fields(cls, v, info):
        if v is None:
            return None
        v_lower = v.lower() if isinstance(v, str) else v
        allowed = {
            "level": CLAIM_LEVEL_VALUES,
            "objectivity": OBJECTIVITY_VALUES,
            "strategy": STRATEGY_VALUES,
            "appeal_direction": APPEAL_DIRECTION_VALUES,
        }
        if v_lower not in allowed.get(info.field_name, ()):
            return None  # 잘못된 값 → None 폴백
        return v_lower


class ClaimGroup(BaseModel):
    """소구 그룹 모델"""
    type: str = Field(default="", description="그룹 타입")
    claims: list[ProductClaim] = Field(default_factory=list, description="그룹 내 소구들")
    weight: float = Field(default=1.0, description="가중치")
    # P7 프롬프트 확장 필드 (Gemini 응답 호환)
    group_id: str | None = Field(default=None, description="그룹 ID (g1, g2, ...)")
    theme: str | None = Field(default=None, description="그룹 테마명")
    core_message: str | None = Field(default=None, description="핵심 메시지 (1문장)")
    mention_count: int | None = Field(default=None, description="언급 횟수")


class ProductBlockAnalysis(BaseModel):
    block_index: int = Field(default=0, description="P10 블록 인덱스")
    time_range: list[float] = Field(default_factory=lambda: [0, 0], description="[시간, 종료]")
    visual_emphasis: str = Field(default="", description="영상이 강조하는 것")
    script_visual_relation: str = Field(default="", description="대본↔영상 관계 (보강/대비/무관)")
    claims: list[ProductClaim] = Field(default_factory=list, description="이 구간의 소구 포인트")


class ProductOutput(BaseModel):
    block_analyses: list[ProductBlockAnalysis] = Field(default_factory=list, description="블록별 영상 강조 분석")
    claim_groups: list[ClaimGroup] = Field(default_factory=list, description="전체 소구 그룹")
    core_selling_point: str = Field(default="", description="핵심 셀링 포인트")
    purchase_reasons: list[str] = Field(default_factory=list, description="제품 구매 이유")


# ── Visual Form (P6/P11에서 사용) ─────────────────────────────────────────


class VisualFormItem(BaseModel):
    form: VisualForm = Field(description="소구형태")
    method: str = Field(description="세부 방식")
    target: str = Field(description="대상/내용")


# ── P9: ENGAGE ────────────────────────────────────────────────────────────


class HookElement(BaseModel):
    appeal_type: str | None = Field(default=None, description="소구점 유형 (price/experience/information/emotion 등)")
    text_banner: bool = Field(default=False, description="텍스트 배너 유무")
    text_banner_content: str | None = Field(default=None, description="배너 내용")
    person_appear: bool = Field(default=False, description="인물 등장 유무")
    product_appear: bool = Field(default=False, description="제품 직접 노출 유무")
    sound_change: bool = Field(default=False, description="효과음/BGM 변화 유무")
    cut_count: int = Field(default=0, description="화면 전환 횟수")
    dominant_element: str = Field(description="가장 지배적인 요소 (1줄 요약)")


class HookScan(BaseModel):
    first_3s: HookElement = Field(description="0~3초 구간 요소 분석")
    first_8s: HookElement = Field(description="0~8초 구간 요소 분석")
    hook_type: str = Field(description="후킹 유형 분류 (question/shock/curiosity/benefit/story 등)")
    summary: str = Field(description="후킹 전략 1줄 요약")


class EngageTrigger(BaseModel):
    time: float = Field(description="시간 (초)")
    trigger: str = Field(description="트리거 설명")


class RetentionAnalysis(BaseModel):
    hook_strength: HookStrength = Field(description="훅 강도")
    hook_reason: str = Field(description="훅 강도 근거")
    hook_scan: HookScan | None = Field(default=None, description="후킹 구간 2단 분해 (3초+8초)")
    rewatch_triggers: list[EngageTrigger] = Field(default_factory=list, description="재시청 트리거")
    share_triggers: list[EngageTrigger] = Field(default_factory=list, description="공유 트리거")
    comment_triggers: list[EngageTrigger] = Field(default_factory=list, description="댓글 트리거")


class RiskZone(BaseModel):
    time_range: list[float] = Field(description="[시작, 종료]")
    risk_level: RiskLevel = Field(description="위험 수준")
    reason: str = Field(description="이탈 위험 사유")


class SafeZone(BaseModel):
    time_range: list[float] = Field(description="[시작, 종료]")
    reason: str = Field(description="안전 구간 사유")


class DropoffAnalysis(BaseModel):
    risk_zones: list[RiskZone] = Field(default_factory=list, description="이탈 위험 구간")
    safe_zones: list[SafeZone] = Field(default_factory=list, description="안전 구간")


class EngageOutput(BaseModel):
    retention_analysis: RetentionAnalysis = Field(description="리텐션 분석")
    dropoff_analysis: DropoffAnalysis = Field(description="이탈 분석")


# ── P_HOOK: 훅 판단 ──────────────────────────────────────────────────────


class TextStrategy(BaseModel):
    content: str = Field(description="텍스트 원문")
    strategy: str = Field(
        description="전략 유형: scarcity/price/urgency/authority/benefit/question/shock/none",
    )

    model_config = {"extra": "ignore"}


class HookJudgment(BaseModel):
    hook_end_sec: float = Field(description="훅 구간 종료 시점 (초)")
    script_hook_type: str | None = Field(default=None, description="대본 훅 유형 (9종)")
    visual_hook_type: str = Field(default="static_talk", description="영상 훅 유형 (8종)")
    hook_summary: str = Field(default="", description="훅 작동 방식 분석 (2~3문장)")
    hook_promise: str = Field(default="", description="훅이 시청자에게 한 약속 (1문장)")
    weakness: str | None = Field(default=None, description="훅의 약한 부분")
    text_strategies: list[TextStrategy] = Field(
        default_factory=list,
        description='훅 구간 텍스트 전략. strategy: scarcity/price/urgency/authority/benefit/question/shock/none',
    )
    visual_appeal: str | None = Field(
        default=None,
        description='제품 비주얼 매력도: strong/moderate/weak/none',
    )
    hook_verdict: str = Field(
        default="unknown",
        description='종합 훅 판정: effective/partial/weak. 에너지+텍스트+비주얼+소구 종합',
    )
    hook_verdict_reason: str = Field(
        default="",
        description='판정 근거 1문장',
    )


# ── P_SCENE: 씬 맥락 해석 ─────────────────────────────────────────────────


class SceneAnalysis(BaseModel):
    scene_id: int
    description: str = Field(description="이 씬이 시청자에게 전달하려는 것 (1문장)")
    style: str = Field(description="연출 스타일")
    role: str = Field(description="설득 구조에서의 역할")
    transition_intent: str = Field(default="", description="이전 씬에서 전환 이유")


class SceneAnalysisOutput(BaseModel):
    scenes: list[SceneAnalysis] = Field(default_factory=list)


# ── P10: SCRIPT ───────────────────────────────────────────────────────────


class ScriptBlock(BaseModel):
    text: str = Field(description="블록 전체 텍스트")
    time_range: list[float] = Field(default_factory=lambda: [0, 0], description="[start, end]")
    summary: str = Field(default="", description="블록 내용 요약")
    persuasion_role: str = Field(default="", description="설득 역할")
    technique: str = Field(default="", description="deprecated — 빈 문자열 유지 (하위 호환)")
    segment_indices: list[int] = Field(default_factory=list, description="STT segment 인덱스")
    word_indices: list[int] = Field(default_factory=list, description="STT word 인덱스")
    block_type: str = Field(default="", description="Block type (9 types)")
    alpha_emotion: str | None = Field(default=None, description="Alpha emotion technique")
    alpha_structure: str | None = Field(default=None, description="Alpha structure technique")
    alpha_connection: str | None = Field(default=None, description="Alpha connection technique")
    script_hook_type: str | None = Field(default=None, description="Script hook type (첫 블록만)")


class ScriptOutput(BaseModel):
    blocks: list[ScriptBlock] = Field(description="대본 블록 목록")
    flow_order: list[str] = Field(default_factory=list, description="블록별 block_type 순서")
    alpha_summary: dict = Field(default_factory=dict, description="전체 alpha 빈도 집계")
    script_hook_type: str | None = Field(default=None, description="첫 블록의 script_hook_type")


# ── P11: MERGE ────────────────────────────────────────────────────────────


class MergedScene(BaseModel):
    scene_id: int = Field(description="씬 인덱스")
    time_range: list[float] = Field(description="[시작, 종료]")
    duration: float = Field(description="씬 길이 (초)")
    frame_count: int = Field(description="프레임 수")
    production: SceneProduction = Field(description="연출 집계")
    style: str | None = Field(default=None, description="영상 스타일")
    style_sub: str | None = Field(default=None, description="스타일 하위")
    role: str | None = Field(default=None, description="씬 역할")
    visual_forms: list[VisualFormItem] = Field(default_factory=list, description="소구형태")
    description: str | None = Field(default=None, description="씬 설명")
    matched_blocks: list[str] = Field(default_factory=list, description="매칭된 블록 유형")


class BlockSceneMapping(BaseModel):
    block_index: int = Field(description="블록 인덱스")
    block_type: str = Field(default="", description="블록 요약")
    matched_scenes: list[int] = Field(description="매칭된 씬 ID 목록")


class MergeOutput(BaseModel):
    scenes: list[MergedScene] = Field(description="병합된 씬 목록")
    style_distribution: dict[str, float] = Field(description="스타일 분포 {style: ratio}")
    style_primary: str | None = Field(default=None, description="1위 스타일")
    style_secondary: str | None = Field(default=None, description="2위 스타일")
    block_scene_mapping: list[BlockSceneMapping] = Field(
        default_factory=list, description="블록-씬 매핑"
    )
