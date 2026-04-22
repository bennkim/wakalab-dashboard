"""P12: BUILD — RecipeJSON 조립 (로컬 전용, API 호출 없음).

P6(씬 분할) + P11(병합) 로직을 흡수하여 P3+P4에서 직접 씬 생성 후 RecipeJSON 조립.
"""

from __future__ import annotations

import logging
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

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
    VoiceType,
)
from core.schemas.pipeline import (
    ClassifyOutput,
    ClaimGroup,
    ExtractOutput,
    HookJudgment,
    ProductClaim,
    ProductOutput,
    ScanOutput,
    SceneAnalysisOutput,
    SceneOutput,
    SceneProduction,
    ScriptOutput,
    STTOutput,
)
from core.schemas.recipe import (
    HookFacts,
    MetaAudio,
    MetaHumanPresence,
    MetaMusic,
    MetaSfx,
    MetaVoice,
    PipelineInfo,
    RecipeAttentionCurve,
    RecipeAttentionPoint,
    RecipeBlock,
    RecipeBlockAnalysis,
    RecipeIdentity,
    RecipeJSON,
    RecipeMeta,
    RecipeProduct,
    RecipeProduction,
    RecipeRhythm,
    RecipeScene,
    RecipeScript,
    RecipeStyleInfo,
    RecipeSummary,
    RecipeVisual,
    RecipeVisualForm,
)

logger = logging.getLogger(__name__)


# ── P6 흡수: 씬 분할 로직 ────────────────────────────────────────────────────

_DEFAULT_PRODUCTION = SceneProduction(
    dominant_shot_type=ShotType.MEDIUM,
    text_usage=TextUsage.NONE,
)


def _majority(values: list[str]) -> str:
    """리스트에서 최빈값 반환. 빈 리스트면 'unknown'."""
    if not values:
        return "unknown"
    return Counter(values).most_common(1)[0][0]


def _frame_in_scene(timestamp: float, start: float, end: float) -> bool:
    """프레임이 씬 구간 [start, end)에 속하는지 확인."""
    return start <= timestamp < end


def _build_scenes_from_p3_p4(
    p3_output: ExtractOutput,
    p4_output: ClassifyOutput | None = None,
) -> list[SceneOutput]:
    """P3 씬 경계 + P4 정성 데이터 → 씬별 집계 (기존 P6 로직)."""
    boundaries = p3_output.scene_boundaries
    p3_frames = p3_output.frames

    p4_frame_map: dict[float, object] = {}
    if p4_output:
        for f in p4_output.frames:
            p4_frame_map[f.timestamp] = f

    scenes: list[SceneOutput] = []

    for idx, boundary in enumerate(boundaries):
        start, end = boundary[0], boundary[1]
        duration = round(end - start, 3)

        scene_frames = [
            f for f in p3_frames if _frame_in_scene(f.timestamp, start, end)
        ]
        frame_count = len(scene_frames)

        if p4_output and p4_frame_map:
            scene_p4 = [
                p4_frame_map[f.timestamp]
                for f in scene_frames
                if f.timestamp in p4_frame_map
            ]
            if scene_p4:
                # text_content 비율 기반 text_usage 산출
                text_frames = [f for f in scene_p4 if f.texts or f.text_content]
                text_ratio = len(text_frames) / len(scene_p4)
                if text_ratio > 0.7:
                    scene_text_usage = TextUsage.HEAVY
                elif text_ratio > 0.3:
                    scene_text_usage = TextUsage.MODERATE
                else:
                    scene_text_usage = TextUsage.NONE
                production = SceneProduction(
                    dominant_shot_type=ShotType(_majority([f.shot_type for f in scene_p4])),
                    text_usage=scene_text_usage,
                )
            else:
                production = _DEFAULT_PRODUCTION
        else:
            production = _DEFAULT_PRODUCTION

        scenes.append(
            SceneOutput(
                scene_id=idx,
                time_range=[start, end],
                duration=duration,
                frame_count=frame_count,
                production=production,
            )
        )

    logger.info("P12 씬 분할: %d scenes from P3+P4", len(scenes))
    return scenes


# ── P11 흡수: 시간축 병합 로직 ────────────────────────────────────────────────


def _overlaps(a_range: list[float], b_range: list[float]) -> bool:
    """두 시간 구간이 겹치는지 판정."""
    return a_range[0] < b_range[1] and b_range[0] < a_range[1]


def _merge_scenes_with_blocks(
    scenes: list[SceneOutput],
    script_output: ScriptOutput | None = None,
) -> tuple[list[RecipeScene], dict[str, float], str | None, str | None]:
    """씬 + P10 블록 시간 겹침 매핑 → RecipeScene + style 분포 (기존 P11 로직)."""
    recipe_scenes: list[RecipeScene] = []

    for scene in scenes:
        matched_blocks: list[str] = []
        if script_output:
            for block in script_output.blocks:
                if _overlaps(scene.time_range, block.time_range):
                    matched_blocks.append(block.summary or "group")

        # visual_forms 검증 및 변환
        visual_forms: list[RecipeVisualForm] = []
        for vf in scene.visual_forms:
            try:
                if isinstance(vf, dict):
                    visual_forms.append(RecipeVisualForm.model_validate(vf))
                else:
                    visual_forms.append(
                        RecipeVisualForm(form=vf.form, method=vf.method, target=vf.target)
                    )
            except Exception as e:
                logger.warning("Invalid visual_form skipped: %s", e)
                continue

        recipe_scenes.append(
            RecipeScene(
                scene_id=scene.scene_id,
                time_range=scene.time_range,
                duration=scene.duration,
                style=scene.style,
                style_sub=scene.style_sub,
                role=scene.role,
                visual_forms=visual_forms,
                production=RecipeProduction(
                    dominant_shot_type=scene.production.dominant_shot_type,
                    text_usage=scene.production.text_usage,
                ),
                description=scene.description,
                matched_blocks=matched_blocks,
            )
        )

    # style_distribution 산출
    style_distribution: dict[str, float] = {}
    style_primary: str | None = None
    style_secondary: str | None = None

    total_duration = sum(s.duration for s in recipe_scenes)
    if total_duration > 0:
        style_durations: dict[str, float] = {}
        for s in recipe_scenes:
            if s.style:
                style_durations[s.style] = style_durations.get(s.style, 0.0) + s.duration

        if style_durations:
            style_distribution = {
                k: round(v / total_duration, 4) for k, v in style_durations.items()
            }
            sorted_styles = sorted(style_distribution.items(), key=lambda x: x[1], reverse=True)
            style_primary = sorted_styles[0][0]
            if len(sorted_styles) > 1:
                style_secondary = sorted_styles[1][0]

    logger.info(
        "P12 씬 병합: %d scenes, style_primary=%s",
        len(recipe_scenes),
        style_primary,
    )
    return recipe_scenes, style_distribution, style_primary, style_secondary


# ── 조립 함수들 ──────────────────────────────────────────────────────────────


def _build_product(p2_output: ScanOutput | None, p7_output: ProductOutput | None) -> RecipeProduct:
    """제품 축 조립."""
    block_analyses = []
    claim_groups = []
    core_selling_point = ""
    purchase_reasons = []

    if p7_output:
        # block_analyses 변환 - claims를 ProductClaim으로 변환
        block_analyses = []
        for ba in p7_output.block_analyses:
            converted_claims = []
            for claim in ba.claims:
                try:
                    if isinstance(claim, dict):
                        converted_claims.append(ProductClaim.model_validate(claim))
                    else:
                        converted_claims.append(claim)
                except Exception as e:
                    logger.warning("Invalid claim skipped: %s", e)
                    continue
                    
            block_analyses.append(RecipeBlockAnalysis(
                block_index=ba.block_index,
                time_range=ba.time_range,
                visual_emphasis=ba.visual_emphasis,
                script_visual_relation=ba.script_visual_relation,
                claims=converted_claims,
            ))
        
        # claim_groups 변환
        converted_claim_groups = []
        for cg in p7_output.claim_groups:
            try:
                if isinstance(cg, dict):
                    converted_claim_groups.append(ClaimGroup.model_validate(cg))
                else:
                    converted_claim_groups.append(cg)
            except Exception as e:
                logger.warning("Invalid claim_group skipped: %s", e)
                continue
        
        claim_groups = converted_claim_groups
        core_selling_point = p7_output.core_selling_point
        purchase_reasons = p7_output.purchase_reasons

    if p2_output:
        return RecipeProduct(
            category=p2_output.product.category,
            category_ko=p2_output.product.category_ko,
            sub_category=p2_output.product.sub_category,
            sub_category_ko=p2_output.product.sub_category_ko,
            name=p2_output.product.name,
            brand=p2_output.product.brand,
            multi_product=p2_output.product.multi_product,
            is_marketing_video=p2_output.is_marketing_video,
            block_analyses=block_analyses,
            claim_groups=claim_groups,
            core_selling_point=core_selling_point,
            purchase_reasons=purchase_reasons,
        )
    return RecipeProduct(
        category=Category.OTHER,
        category_ko="기타",
        sub_category="unknown",
        sub_category_ko="미분류",
        is_marketing_video=True,
        block_analyses=block_analyses,
        claim_groups=claim_groups,
        core_selling_point=core_selling_point,
        purchase_reasons=purchase_reasons,
    )


def _build_script(
    p10_output: ScriptOutput | None,
) -> RecipeScript:
    """대본 축 조립."""
    if p10_output:
        blocks = []
        for block in p10_output.blocks:
            blocks.append(
                RecipeBlock(
                    text=block.text,
                    time_range=block.time_range,
                    summary=block.summary,
                    persuasion_role=block.persuasion_role,
                    technique=block.technique,
                    segment_indices=block.segment_indices,
                    word_indices=getattr(block, 'word_indices', []),
                    block_type=block.block_type,
                    alpha_emotion=block.alpha_emotion,
                    alpha_structure=block.alpha_structure,
                    alpha_connection=block.alpha_connection,
                )
            )
        return RecipeScript(
            blocks=blocks,
            flow_order=p10_output.flow_order,
            alpha_summary=p10_output.alpha_summary,
        )
    return RecipeScript()


def _build_visual(
    p3_output: ExtractOutput | None,
    p4_output: ClassifyOutput | None,
    p10_output: ScriptOutput | None,
) -> RecipeVisual:
    """영상 축 조립: P3+P4→씬 분할→P10 블록 매핑→RecipeVisual."""
    scenes: list[RecipeScene] = []
    style_distribution: dict[str, float] = {}
    style_primary: str | None = None
    style_secondary: str | None = None

    if p3_output:
        # 씬 분할 (기존 P6)
        raw_scenes = _build_scenes_from_p3_p4(p3_output, p4_output)
        # 블록 매핑 + style 분포 (기존 P11)
        scenes, style_distribution, style_primary, style_secondary = _merge_scenes_with_blocks(
            raw_scenes, p10_output
        )

    # P3 temporal (P5 흡수) → rhythm
    rhythm: RecipeRhythm | None = None
    if p3_output and p3_output.attention_curve and p3_output.cut_rhythm_detail:
        attention_points = [
            RecipeAttentionPoint(t=p.t, score=p.score)
            for p in p3_output.attention_curve.points
        ]
        total_cuts = len(p3_output.scene_boundaries)
        total_duration = p3_output.scene_boundaries[-1][-1] if p3_output.scene_boundaries else 0.0
        avg_cut_duration = round(total_duration / total_cuts, 2) if total_cuts > 0 else 0.0
        rhythm = RecipeRhythm(
            cut_rhythm=p3_output.cut_rhythm_detail.pattern,
            attention_arc=p3_output.attention_arc or AttentionArc.FLAT,
            tempo_level=p3_output.tempo_level or TempoLevel.MEDIUM,
            total_cuts=total_cuts,
            avg_cut_duration=avg_cut_duration,
            attention_curve=RecipeAttentionCurve(
                points=attention_points,
                peak_timestamps=p3_output.attention_curve.peak_timestamps,
                avg=p3_output.attention_curve.avg,
            ),
        )

    return RecipeVisual(
        scenes=scenes,
        style_distribution=style_distribution,
        style_primary=style_primary,
        style_secondary=style_secondary,
        rhythm=rhythm,
    )


def _build_meta(
    p2_output: ScanOutput | None,
    output_language: str = "ko",
    p1_output: STTOutput | None = None,
) -> RecipeMeta:
    """메타 정보 조립."""
    video_language = getattr(p1_output, "language", None) if p1_output else None

    if p2_output:
        m = p2_output.meta
        a = p2_output.audio
        return RecipeMeta(
            platform=m.platform,
            duration=m.duration,
            aspect_ratio=m.aspect_ratio,
            target_audience=m.target_audience,
            product_exposure_pct=m.product_exposure_pct,
            product_first_appear=m.product_first_appear,
            human_presence=MetaHumanPresence(
                has_face=m.human_presence.has_face,
                type=m.human_presence.type,
                face_exposure=m.human_presence.face_exposure,
                face_exposure_pct=m.human_presence.face_exposure_pct,
            ),
            audio=MetaAudio(
                music=MetaMusic(
                    present=a.music.present,
                    genre=a.music.genre,
                    energy_profile=a.music.energy_profile,
                ),
                voice=MetaVoice(type=a.voice.type, tone=a.voice.tone),
                sfx=MetaSfx(used=a.sfx.used, types=a.sfx.types),
            ),
            output_language=output_language,
            video_language=video_language,
        )
    return RecipeMeta(
        platform=Platform.REELS,
        duration=0.0,
        aspect_ratio="9:16",
        target_audience="일반",
        product_exposure_pct=0,
        product_first_appear=0.0,
        human_presence=MetaHumanPresence(
            has_face=False,
            type=HumanPresenceType.NONE,
            face_exposure=FaceExposure.NONE,
        ),
        audio=MetaAudio(
            music=MetaMusic(present=False),
            voice=MetaVoice(type=VoiceType.NONE),
            sfx=MetaSfx(used=False),
        ),
        output_language=output_language,
        video_language=video_language,
    )


_BLOCK_LABELS = {
    "ko": {
        "benefit": "장점", "demo": "시연", "cta": "행동유도",
        "pain_point": "고민제기", "social_proof": "후기/반응", "differentiation": "차별점",
        "authority": "전문가", "experience": "경험", "spec": "기능", "trust": "신뢰",
        "value": "가치", "proof": "증거", "promotion": "할인/혜택", "other": "기타",
    },
    "en": {
        "benefit": "Benefit", "demo": "Demo", "cta": "CTA",
        "pain_point": "Pain Point", "social_proof": "Social Proof", "differentiation": "Differentiation",
        "authority": "Authority", "experience": "Experience", "spec": "Spec", "trust": "Trust",
        "value": "Value", "proof": "Proof", "promotion": "Promotion", "other": "Other",
    },
    "ja": {
        "benefit": "ベネフィット", "demo": "デモ", "cta": "CTA",
        "pain_point": "問題提起", "social_proof": "社会的証拠", "differentiation": "差別化",
        "authority": "専門家", "experience": "経験", "spec": "機能", "trust": "信頼",
        "value": "価値", "proof": "証拠", "promotion": "プロモーション", "other": "その他",
    },
}

_CLAIM_TYPE_LABELS = {
    "ko": {
        "composition": "성분/원료", "function": "기능/효과", "experience": "체험/후기",
        "trust": "신뢰/권위", "value": "가격/가치", "comparison": "비교/차별",
    },
    "en": {
        "composition": "Ingredients", "function": "Function/Effect", "experience": "Experience/Review",
        "trust": "Trust/Authority", "value": "Price/Value", "comparison": "Comparison",
    },
    "ja": {
        "composition": "成分/原料", "function": "機能/効果", "experience": "体験/レビュー",
        "trust": "信頼/権威", "value": "価格/価値", "comparison": "比較/差別化",
    },
}

_STYLE_LABELS = {
    "ko": {
        "demo": "데모", "review": "리뷰", "problem_solution": "문제해결",
        "before_after": "전후비교", "story": "스토리", "listicle": "리스트",
        "trend_ride": "트렌드", "promotion": "프로모션", "sensory": "감성",
        "explanation": "설명", "visual": "시각적",
    },
    "en": {
        "demo": "Demo", "review": "Review", "problem_solution": "Problem-Solution",
        "before_after": "Before/After", "story": "Story", "listicle": "Listicle",
        "trend_ride": "Trend", "promotion": "Promotion", "sensory": "Sensory",
        "explanation": "Explainer", "visual": "Visual",
    },
    "ja": {
        "demo": "デモ", "review": "レビュー", "problem_solution": "問題解決",
        "before_after": "ビフォーアフター", "story": "ストーリー", "listicle": "リスト",
        "trend_ride": "トレンド", "promotion": "プロモーション", "sensory": "感性",
        "explanation": "解説", "visual": "ビジュアル",
    },
}

_BLOCK_KO = _BLOCK_LABELS["ko"]
_CLAIM_TYPE_KO = _CLAIM_TYPE_LABELS["ko"]
_STYLE_KO = _STYLE_LABELS["ko"]


def _build_identity(p2_output: ScanOutput | None) -> RecipeIdentity:
    """제품/영상 정체성 조립 — P02 SCAN 결과에서 추출."""
    if p2_output:
        return RecipeIdentity(
            category=p2_output.product.category,
            category_ko=p2_output.product.category_ko,
            sub_category=p2_output.product.sub_category,
            sub_category_ko=p2_output.product.sub_category_ko,
            name=p2_output.product.name,
            brand=p2_output.product.brand,
            is_marketing_video=p2_output.is_marketing_video,
            platform=p2_output.meta.platform,
            target_audience=p2_output.meta.target_audience,
        )
    return RecipeIdentity(
        category=Category.OTHER,
        category_ko="기타",
        sub_category="unknown",
        sub_category_ko="미분류",
        is_marketing_video=True,
        platform=Platform.REELS,
        target_audience="일반",
    )


def _build_style_info(
    style_distribution: dict[str, float],
    style_primary: str | None,
    style_secondary: str | None,
) -> RecipeStyleInfo:
    """영상 스타일 요약."""
    return RecipeStyleInfo(
        primary=style_primary,
        secondary=style_secondary,
        distribution=style_distribution,
    )


_STRATEGY_TEMPLATES = {
    "ko": {"focus": "{claim} 중심 {style}형. {flow} 구조.", "tempo": "템포: {tempo}", "fallback": "분석 데이터 부족"},
    "en": {"focus": "{claim}-focused {style}. {flow} structure.", "tempo": "Tempo: {tempo}", "fallback": "Insufficient data"},
    "ja": {"focus": "{claim}中心の{style}型。{flow}構造。", "tempo": "テンポ: {tempo}", "fallback": "分析データ不足"},
}

_TEMPO_LABELS = {
    "ko": {"fast": "빠름", "medium": "보통", "slow": "느림"},
    "en": {"fast": "Fast", "medium": "Medium", "slow": "Slow"},
    "ja": {"fast": "速い", "medium": "普通", "slow": "遅い"},
}


def _build_strategy(
    style_primary: str | None,
    p3_output: ExtractOutput | None,
    p7_output: ProductOutput | None = None,
    output_language: str = "ko",
) -> str:
    """전략 요약 생성: "{소구유형} 중심 {스타일}형." """
    claim_type_map = _CLAIM_TYPE_LABELS.get(output_language, _CLAIM_TYPE_LABELS["en"])
    style_map = _STYLE_LABELS.get(output_language, _STYLE_LABELS["en"])
    tmpl = _STRATEGY_TEMPLATES.get(output_language, _STRATEGY_TEMPLATES["en"])
    tempo_map = _TEMPO_LABELS.get(output_language, _TEMPO_LABELS["en"])

    claims_top_label: str | None = None
    if p7_output and p7_output.claim_groups:
        # ClaimGroup 객체들에서 type 추출
        type_counter = Counter(
            g.type if hasattr(g, 'type') else str(g) 
            for g in p7_output.claim_groups
        )
        if type_counter:
            top_type = type_counter.most_common(1)[0][0]
            claims_top_label = claim_type_map.get(top_type, top_type)

    style_label: str | None = None
    if style_primary:
        sp = style_primary.value if hasattr(style_primary, "value") else str(style_primary)
        style_label = style_map.get(sp, sp)

    parts = []
    if claims_top_label:
        parts.append(claims_top_label)
    if style_label:
        parts.append(style_label)
    if p3_output and p3_output.tempo_level:
        tempo_val = p3_output.tempo_level.value if hasattr(p3_output.tempo_level, "value") else str(p3_output.tempo_level)
        parts.append(tmpl["tempo"].format(tempo=tempo_map.get(tempo_val, tempo_val)))
    if parts:
        return " / ".join(parts) + "."
    return tmpl["fallback"]


# ── Hook Facts (R80) ─────────────────────────────────────────────────────────


HOOK_BODY_MAP = {
    "pain_trigger": ["benefit", "proof", "demo"],
    "belief_break": ["proof", "demo", "benefit"],
    "specific_number": ["demo", "proof"],
    "provocative": ["benefit", "proof"],
    "curiosity_gap": ["benefit", "demo", "proof"],
    "authority_intro": ["proof", "demo"],
    "target_callout": ["benefit", "pain_trigger"],
    "story_open": ["benefit", "social_proof"],
    "result_first": ["demo", "proof"],
}


def _classify_visual_hook_type(first_p4, p3_output, scene_boundaries) -> str:
    """P4 첫 프레임 + P3 에너지로 영상 훅 유형 판정."""
    if not first_p4:
        return "static_talk"

    # 씬 전환 빈도 체크
    cuts_in_3s = len([b for b in scene_boundaries if b <= 3.0])
    if cuts_in_3s >= 2:
        return "scene_change"

    # 전후 비교 (첫 3초 내 씬 경계 1개)
    if cuts_in_3s == 1:
        return "before_after"

    # 텍스트 먼저 (인물 없이)
    if first_p4.text_content is not None and not first_p4.has_person:
        return "text_first"

    # 제품 바로 등장
    if first_p4.has_product and not first_p4.has_person:
        return "product_reveal"

    # 인물 클로즈업
    if first_p4.has_person and first_p4.shot_type == "closeup":
        return "face_closeup"

    # 높은 에너지 시작 (action)
    if p3_output and p3_output.frames:
        first_3 = [f for f in p3_output.frames if f.timestamp <= 3.0]
        avg_energy = sum(f.edge_diff for f in first_3) / len(first_3) if first_3 else 0
        if avg_energy > 40:
            return "action_start"

    # 색상 급변
    if p3_output and p3_output.frames and p3_output.frames[0].color_diff > 1.0:
        return "pattern_break"

    # 인물 있지만 정적
    if first_p4.has_person:
        return "static_talk"

    return "static_talk"


def _build_hook_facts(
    p1_output: STTOutput | None,
    p3_output: ExtractOutput | None,
    p4_output: ClassifyOutput | None,
    p10_output: ScriptOutput | None,
    scene_boundaries: list[float],
) -> HookFacts:
    """기존 파이프라인 데이터를 조합하여 훅 팩트 생성 (API 호출 없음)."""
    has_narration = p1_output.narration_type != "none" if p1_output else False

    # ── Script 팩트 ──
    script_hook_type = None
    if p10_output:
        script_hook_type = p10_output.script_hook_type

    # ── Visual 팩트 (P4 첫 프레임) ──
    first_p4 = p4_output.frames[0] if p4_output and p4_output.frames else None
    has_text_at_0s = bool(first_p4.texts) if first_p4 else False
    has_person_at_0s = first_p4.has_person if first_p4 else False
    has_product_at_0s = first_p4.has_product if first_p4 else False
    shot_type_at_0s = first_p4.shot_type if first_p4 else None
    text_content_at_0s = " ".join(t.content for t in first_p4.texts) if first_p4 and first_p4.texts else (first_p4.text_content if first_p4 else None)
    text_position_at_0s = first_p4.texts[0].position if first_p4 and first_p4.texts else (first_p4.text_position if first_p4 else None)

    # ── Visual Hook Type 판정 (룰 기반) ──
    visual_hook_type = _classify_visual_hook_type(
        first_p4, p3_output, scene_boundaries
    )

    # ── 에너지 팩트 (P3) ──
    first_frame_edge_diff = 0.0
    first_3s_energy = 0.0
    overall_energy = 0.0

    if p3_output and p3_output.frames:
        all_frames = p3_output.frames
        first_frame_edge_diff = all_frames[0].edge_diff if all_frames else 0.0

        first_3 = [f for f in all_frames if f.timestamp <= 3.0]
        all_energies = [f.edge_diff + f.color_diff for f in all_frames]
        first_3_energies = [f.edge_diff + f.color_diff for f in first_3]

        overall_energy = sum(all_energies) / len(all_energies) if all_energies else 0.0
        first_3s_energy = sum(first_3_energies) / len(first_3_energies) if first_3_energies else 0.0

    ratio = round(first_3s_energy / overall_energy, 2) if overall_energy > 0 else 0.0

    # ── 빈 화면 체크 ──
    blank_start = first_frame_edge_diff < 5.0 if p3_output and p3_output.frames else True

    # ── 첫 3초 씬 컷 수 ──
    scene_cuts_in_first_3s = len([b for b in scene_boundaries if b <= 3.0])

    return HookFacts(
        has_narration=has_narration,
        script_hook_type=script_hook_type,
        visual_hook_type=visual_hook_type,
        has_text_at_0s=has_text_at_0s,
        has_person_at_0s=has_person_at_0s,
        has_product_at_0s=has_product_at_0s,
        shot_type_at_0s=str(shot_type_at_0s) if shot_type_at_0s else None,
        text_content_at_0s=text_content_at_0s,
        text_position_at_0s=text_position_at_0s,
        blank_start=blank_start,
        first_frame_edge_diff=round(first_frame_edge_diff, 1),
        first_3s_visual_energy_avg=round(first_3s_energy, 1),
        overall_visual_energy_avg=round(overall_energy, 1),
        first_3s_vs_overall_ratio=ratio,
        scene_cuts_in_first_3s=scene_cuts_in_first_3s,
    )


# ── position_slot / hook_zone / risk_zones (R87) ──────────────────────────────


def _assign_position_slot(
    block_index: int,
    total_blocks: int,
    time_range: list[float],
    video_duration: float,
    hook_end_sec: float | None = None,
) -> str:
    """블록의 영상 내 위치 슬롯 할당."""
    start = time_range[0]
    if hook_end_sec and start < hook_end_sec and block_index == 0:
        return "hook"
    relative_pos = start / video_duration if video_duration > 0 else 0
    if relative_pos < 0.25:
        return "early"
    elif relative_pos < 0.50:
        return "middle"
    elif relative_pos < 0.75:
        return "late"
    else:
        return "close"


def _compute_risk_zones(
    attention_curve: "RecipeAttentionCurve",
    blocks: list["RecipeBlock"],
) -> list[dict]:
    """어텐션 점수가 직전 대비 30%+ 하락하는 구간."""
    risk_zones: list[dict] = []
    points = attention_curve.points

    for i in range(1, len(points)):
        prev = points[i - 1].score
        curr = points[i].score
        if prev > 0 and (prev - curr) / prev > 0.3 and prev > 20:
            t = points[i].t
            matched_block = None
            for b in blocks:
                if b.time_range[0] <= t <= b.time_range[1]:
                    matched_block = b.block_type
                    break
            risk_zones.append({
                "time_range": [points[i - 1].t, points[i].t],
                "drop_from": prev,
                "drop_to": curr,
                "drop_pct": round((prev - curr) / prev * 100),
                "block_type": matched_block,
            })
    return risk_zones


# ── run() ────────────────────────────────────────────────────────────────────


async def run(
    p3_output: ExtractOutput | None = None,
    p4_output: ClassifyOutput | None = None,
    p1_output: STTOutput | None = None,
    p2_output: ScanOutput | None = None,
    p7_output: ProductOutput | None = None,
    p10_output: ScriptOutput | None = None,
    p_hook_output: HookJudgment | None = None,
    p_scene_output: SceneAnalysisOutput | None = None,
    output_language: str = "ko",
) -> RecipeJSON:
    """P12 실행: P3+P4로 씬 분할 → P10 블록 매핑 → RecipeJSON 조립.

    Args:
        p3_output: P3 추출+temporal
        p4_output: P4 프레임 분류
        p1_output: P1 STT
        p2_output: P2 SCAN
        p7_output: P7 PRODUCT
        p10_output: P10 SCRIPT
        p_hook_output: P_HOOK 훅 판단 (LLM 기반)
        p_scene_output: P_SCENE 씬 맥락 해석 (LLM 기반)

    Returns:
        RecipeJSON
    """
    try:
        logger.info("P12 BUILD 시작")

        visual = _build_visual(p3_output, p4_output, p10_output)

        recipe = RecipeJSON(
            summary=RecipeSummary(
                strategy=_build_strategy(visual.style_primary, p3_output, p7_output, output_language)
            ),
            identity=_build_identity(p2_output),
            style=_build_style_info(visual.style_distribution, visual.style_primary, visual.style_secondary),
            scenes=visual.scenes,
            product=_build_product(p2_output, p7_output),
            script=_build_script(p10_output),
            visual=visual,
            meta=_build_meta(p2_output, output_language, p1_output),
            pipeline=PipelineInfo(
                schema_version="3.0",
                analyzed_at=datetime.now(timezone.utc),
            ),
        )

        # ── Hook Facts 생성 (R80) ──
        scene_boundaries_flat = []
        if p3_output and p3_output.scene_boundaries:
            scene_boundaries_flat = [b[0] for b in p3_output.scene_boundaries]

        hook_facts = _build_hook_facts(p1_output, p3_output, p4_output, p10_output, scene_boundaries_flat)

        # ── P_HOOK 결과 통합 (R87) ──
        if p_hook_output:
            hook_facts.script_hook_type = p_hook_output.script_hook_type or hook_facts.script_hook_type
            hook_facts.visual_hook_type = p_hook_output.visual_hook_type or hook_facts.visual_hook_type
            hook_facts.hook_end_sec = p_hook_output.hook_end_sec
            hook_facts.hook_summary = p_hook_output.hook_summary
            hook_facts.hook_promise = p_hook_output.hook_promise
            hook_facts.weakness = p_hook_output.weakness
            hook_facts.text_strategies = p_hook_output.text_strategies
            hook_facts.visual_appeal = p_hook_output.visual_appeal
            hook_facts.hook_verdict = p_hook_output.hook_verdict
            hook_facts.hook_verdict_reason = p_hook_output.hook_verdict_reason

        # RecipeBlock 조립 후 first_block 정보 채우기
        if recipe.script.blocks:
            fb = recipe.script.blocks[0]
            hook_facts.first_block_text = fb.text
            hook_facts.first_sentence_length = len(fb.text)
            hook_facts.first_block_end_sec = fb.time_range[1] if fb.time_range else None
            hook_facts.alpha_emotion = fb.alpha_emotion
            hook_facts.alpha_structure = fb.alpha_structure
            hook_facts.alpha_connection = fb.alpha_connection
            # hook_to_body_consistency 계산
            if hook_facts.script_hook_type and len(recipe.script.blocks) > 1:
                expected = HOOK_BODY_MAP.get(hook_facts.script_hook_type, [])
                remaining_types = [b.block_type for b in recipe.script.blocks[1:]]
                hook_facts.hook_to_body_consistency = any(t in remaining_types for t in expected)

        recipe.hook_analysis = hook_facts

        # ── position_slot + hook_zone 할당 (R87) ──
        hook_end = hook_facts.hook_end_sec if hook_facts.hook_end_sec else 3.0
        video_duration = recipe.meta.duration
        total_blocks = len(recipe.script.blocks)
        for idx, block in enumerate(recipe.script.blocks):
            block.position_slot = _assign_position_slot(
                idx, total_blocks, block.time_range, video_duration, hook_end
            )
            if block.time_range[0] < hook_end:
                block.hook_zone = True

        # ── 정량 risk_zones 계산 (R87) ──
        if visual.rhythm and visual.rhythm.attention_curve:
            recipe.risk_zones = _compute_risk_zones(
                visual.rhythm.attention_curve, recipe.script.blocks
            )

        # ── P_SCENE 결과 통합 (R87) ──
        if p_scene_output:
            for scene_analysis in p_scene_output.scenes:
                for scene in recipe.scenes:
                    if scene.scene_id == scene_analysis.scene_id:
                        scene.style = scene_analysis.style
                        scene.role = scene_analysis.role
                        scene.description = scene_analysis.description
                        scene.transition_intent = scene_analysis.transition_intent
                        break

        logger.info(
            "P12 BUILD 완료: schema=%s, scenes=%d, hook=%s/%s, risk_zones=%d",
            recipe.schema_version,
            len(recipe.visual.scenes),
            hook_facts.script_hook_type,
            hook_facts.visual_hook_type,
            len(recipe.risk_zones),
        )
        return recipe

    except KeyError as e:
        logger.error("p12_build: missing required field: %s", e, exc_info=True)
        raise
    except Exception as e:
        logger.error("p12_build failed: %s", e, exc_info=True)
        raise


async def run_and_save(
    output_dir: Path | str | None = None,
    **kwargs,
) -> RecipeJSON:
    """run() 실행 후 결과를 JSON 파일로 저장."""
    result = await run(**kwargs)
    if output_dir:
        out_path = Path(output_dir) / "recipe.json"
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_text(
            result.model_dump_json(indent=2),
            encoding="utf-8",
        )
        logger.info("P12 saved to %s", out_path)
    return result
