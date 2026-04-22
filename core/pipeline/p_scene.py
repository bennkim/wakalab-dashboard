"""P_SCENE: 씬 맥락 해석 — P4 frame descriptions를 씬 단위로 집계하고 LLM이 맥락을 해석.

씬별 style/role/description/transition_intent를 생성한다.
"""

from __future__ import annotations

import asyncio
import json
import logging

from google.genai import types

from core.gemini_utils import make_client
from core.schemas.pipeline import (
    ClassifyOutput,
    ExtractOutput,
    SceneAnalysis,
    SceneAnalysisOutput,
    ScanOutput,
    ScriptOutput,
)

logger = logging.getLogger(__name__)

MODEL = "gemini-2.5-flash"
MAX_RETRIES = 3

PROMPT = """이 숏폼 영상의 씬별 분석 데이터입니다.

## 씬 목록:
{scenes}

## 대본 블록 (시간 매칭 참고):
{blocks}

## 제품: {product} ({category})

각 씬에 대해 판단해주세요:

1. description: 이 씬이 시청자에게 전달하려는 것 (1문장, 한국어)
   - 프레임 descriptions를 종합하여 맥락 해석
   - "뭐가 보이는가"가 아니라 "왜 보여주는가"

2. style: 연출 스타일 (하나만 선택)
   - talking_head / product_demo / text_overlay / lifestyle
   - comparison / unboxing / b_roll / testimonial

3. role: 이 씬의 설득 구조 역할 (하나만 선택)
   - hook / proof / demo / emotional_appeal / social_proof
   - cta / transition / context_setting / problem_show

4. transition_intent: 이전 씬에서 이 씬으로 왜 전환했는가 (1문장)
   - 첫 씬은 "영상 시작"

All text output (description, role, transition_intent) must be in {output_language}.

JSON 배열로 응답:"""

_RESPONSE_SCHEMA = {
    "type": "ARRAY",
    "items": {
        "type": "OBJECT",
        "properties": {
            "scene_id": {"type": "INTEGER"},
            "description": {"type": "STRING"},
            "style": {"type": "STRING"},
            "role": {"type": "STRING"},
            "transition_intent": {"type": "STRING"},
        },
        "required": ["scene_id", "description", "style", "role"],
    },
}


def _build_scene_input(
    p3_output: ExtractOutput,
    p4_output: ClassifyOutput,
    p10_output: ScriptOutput | None,
    p2_output: ScanOutput | None,
) -> list[dict]:
    """OpenCV 씬별로 P4 frame descriptions 집계."""
    scenes = []
    boundaries = p3_output.scene_boundaries  # [[start, end], ...]

    for i, boundary in enumerate(boundaries):
        start = boundary[0]
        end = boundary[1]

        # 이 씬 구간의 P4 프레임들
        scene_frames = [f for f in p4_output.frames if start <= f.timestamp < end]

        frame_descriptions = [f.description for f in scene_frames if f.description]
        text_contents = [f.text_content for f in scene_frames if f.text_content]
        shot_types = [f.shot_type for f in scene_frames]
        has_product = any(f.has_product for f in scene_frames)
        has_person = any(f.has_person for f in scene_frames)

        scenes.append({
            "scene_id": i,
            "time_range": [round(start, 1), round(end, 1)],
            "frame_descriptions": frame_descriptions,
            "text_contents": text_contents,
            "dominant_shot": max(set(shot_types), key=shot_types.count) if shot_types else "unknown",
            "has_product": has_product,
            "has_person": has_person,
        })

    return scenes


def _build_blocks_text(p10_output: ScriptOutput | None) -> str:
    """P10 블록을 프롬프트용 텍스트로 변환."""
    if not p10_output or not p10_output.blocks:
        return "(대본 없음)"
    blocks = []
    for idx, b in enumerate(p10_output.blocks):
        blocks.append({
            "index": idx,
            "time_range": b.time_range,
            "text": b.text,
            "block_type": b.block_type,
            "persuasion_role": b.persuasion_role,
        })
    return json.dumps(blocks, ensure_ascii=False, default=str)


def _fallback_scenes(scene_input: list[dict]) -> list[SceneAnalysis]:
    """P4 데이터 기반 룰 기반 생성."""
    result = []
    for s in scene_input:
        # 룰 기반 style
        if s["has_person"] and s["dominant_shot"] == "closeup":
            style = "talking_head"
        elif s["has_product"] and not s["has_person"]:
            style = "product_demo"
        elif s["text_contents"]:
            style = "text_overlay"
        else:
            style = "b_roll"

        desc = "; ".join(s["frame_descriptions"][:2]) if s["frame_descriptions"] else ""

        result.append(SceneAnalysis(
            scene_id=s["scene_id"],
            description=desc,
            style=style,
            role="",
            transition_intent="",
        ))
    return result


def _extract_usage(response) -> dict:
    """Gemini response에서 usage_metadata 추출."""
    usage = {"input_tokens": 0, "output_tokens": 0, "model": MODEL}
    meta = getattr(response, "usage_metadata", None)
    if meta:
        usage["input_tokens"] = getattr(meta, "prompt_token_count", 0) or 0
        usage["output_tokens"] = getattr(meta, "candidates_token_count", 0) or 0
    return usage


async def run(
    p3_output: ExtractOutput | None,
    p4_output: ClassifyOutput | None,
    p10_output: ScriptOutput | None = None,
    p2_output: ScanOutput | None = None,
    api_key: str | None = None,
    output_language: str = "ko",
) -> tuple[SceneAnalysisOutput, dict]:
    """P_SCENE 실행 — 씬 맥락 해석."""
    # 필수 입력 검증
    if not p3_output or not p4_output or not p3_output.scene_boundaries:
        logger.warning("[P_SCENE] 필수 입력 누락 → 빈 결과 반환")
        return SceneAnalysisOutput(scenes=[]), {"input_tokens": 0, "output_tokens": 0, "model": MODEL}

    scene_input = _build_scene_input(p3_output, p4_output, p10_output, p2_output)

    if not scene_input:
        return SceneAnalysisOutput(scenes=[]), {"input_tokens": 0, "output_tokens": 0, "model": MODEL}

    # 제품 정보
    product_name = "unknown"
    category = "other"
    if p2_output:
        product_name = p2_output.product.name or "unknown"
        category = str(p2_output.product.category)

    prompt = PROMPT.format(
        scenes=json.dumps(scene_input, ensure_ascii=False, default=str),
        blocks=_build_blocks_text(p10_output),
        product=product_name,
        category=category,
        output_language=output_language,
    )

    client = make_client(api_key)

    for attempt in range(MAX_RETRIES):
        try:
            response = await client.aio.models.generate_content(
                model=MODEL,
                contents=[types.Part.from_text(text=prompt)],
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=_RESPONSE_SCHEMA,
                    temperature=0,
                ),
            )
            parsed = json.loads(response.text)
            usage = _extract_usage(response)

            scenes = [SceneAnalysis(**item) for item in parsed]
            result = SceneAnalysisOutput(scenes=scenes)
            logger.info("[P_SCENE] %d씬 분석 완료", len(scenes))
            return result, usage

        except Exception as e:
            if attempt < MAX_RETRIES - 1:
                wait = 2**attempt * 5
                logger.warning(
                    "P_SCENE 재시도 %d/%d (%s), %ds 대기...",
                    attempt + 1, MAX_RETRIES, type(e).__name__, wait,
                )
                await asyncio.sleep(wait)
            else:
                logger.error("P_SCENE 최종 실패 (%d회 시도): %s", MAX_RETRIES, e)
                fallback = _fallback_scenes(scene_input)
                return SceneAnalysisOutput(scenes=fallback), {"input_tokens": 0, "output_tokens": 0, "model": MODEL}

    # unreachable
    fallback = _fallback_scenes(scene_input)
    return SceneAnalysisOutput(scenes=fallback), {"input_tokens": 0, "output_tokens": 0, "model": MODEL}
