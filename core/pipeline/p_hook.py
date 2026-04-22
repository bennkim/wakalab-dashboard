"""P_HOOK: 훅 판단 — 첫 10초 데이터로 훅 경계와 유형을 LLM이 판단.

P10에 hook_end_sec를 전달하여 블록 분리 정확도를 향상시킨다.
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
    HookJudgment,
    STTOutput,
)

logger = logging.getLogger(__name__)

MODEL = "gemini-2.5-flash"
MAX_RETRIES = 3

PROMPT = """이 숏폼 영상의 첫 10초 데이터입니다.

## STT (word-level):
{stt}

## 프레임별 분석:
{frames}

## 에너지 (변화량):
{energy}

## 제품: {product} ({category})

판단해주세요:

1. hook_end_sec: 훅 구간이 끝나는 시점 (초)
   - 시청자가 "이 영상 볼만하다"고 판단하는 지점
   - 최대 3.5초. 3.5초를 넘으면 그건 훅이 아니라 본문 시작
   - word timestamp를 참고하여 정확한 끝 시점을 초 단위로 지정
   - 제품 설명, 성분 나열은 훅이 아님 — 호기심/충격/공감을 유발하는 부분까지만

2. script_hook_type: 대본 훅 유형 (나레이션 없으면 null)
   - pain_trigger / belief_break / specific_number / provocative / curiosity_gap
   - authority_intro / target_callout / story_open / result_first

3. visual_hook_type: 영상 훅 유형
   - face_closeup / text_first / product_reveal / action_start
   - before_after / scene_change / static_talk / pattern_break

4. hook_summary: 이 훅이 어떻게 작동하는가 (대본 × 영상 × 텍스트 × 에너지 교차 분석, 2~3문장)

5. hook_promise: 훅이 시청자에게 한 약속 (1문장)

6. weakness: 훅의 약한 부분 (없으면 null)

7. text_strategies: 훅 구간의 화면 텍스트별 전략 분석 (배열)
   - 각 텍스트에 대해: content(원문), strategy(전략 유형)
   - strategy 유형: scarcity(희소성/수량한정), price(가격/할인), urgency(긴급/시간한정),
     authority(전문가/인증), benefit(효과/혜택), question(질문/호기심), shock(충격/반전), none(전략 없음)
   - 화면에 텍스트가 없으면 빈 배열 []
   - 예: [{{"content": "200박스 한정", "strategy": "scarcity"}}, {{"content": "1만원대 특가", "strategy": "price"}}]

8. visual_appeal: 제품 비주얼 매력도
   - strong: 제품이 매력적으로 보임 (클로즈업, 조명, 질감 등)
   - moderate: 제품이 보이지만 특별한 연출 없음
   - weak: 제품이 잘 안 보이거나 매력 없음
   - none: 제품 미노출

9. hook_verdict: 종합 훅 판정
   - effective: 훅 성립 (에너지/텍스트/비주얼/소구 중 2개 이상 강함)
   - partial: 부분 성립 (1개만 강함, 나머지 보완 필요)
   - weak: 훅 약함 (전반적으로 약함)
   - 주의: 에너지가 낮아도 텍스트 전략이 강하거나 제품 비주얼이 매력적이면 effective 가능

10. hook_verdict_reason: 판정 근거 1문장
   - 예: "에너지는 낮지만 희소성+가격 텍스트와 참외 클로즈업으로 훅 성립"

All text output (hook_summary, hook_promise, weakness, hook_verdict_reason) must be in {output_language}.

JSON으로 응답:"""

_RESPONSE_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "hook_end_sec": {"type": "NUMBER"},
        "script_hook_type": {"type": "STRING"},
        "visual_hook_type": {"type": "STRING"},
        "hook_summary": {"type": "STRING"},
        "hook_promise": {"type": "STRING"},
        "weakness": {"type": "STRING"},
        "text_strategies": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "content": {"type": "STRING"},
                    "strategy": {"type": "STRING"},
                },
                "required": ["content", "strategy"],
            },
        },
        "visual_appeal": {"type": "STRING"},
        "hook_verdict": {"type": "STRING"},
        "hook_verdict_reason": {"type": "STRING"},
    },
    "required": [
        "hook_end_sec", "visual_hook_type", "hook_summary",
        "text_strategies", "visual_appeal", "hook_verdict", "hook_verdict_reason",
    ],
}


def _build_hook_input(
    p1_output: STTOutput | None,
    p3_output: ExtractOutput | None,
    p4_output: ClassifyOutput | None,
) -> dict:
    """첫 10초 데이터만 추출."""

    # STT 첫 10초
    stt_first_10: list = []
    if p1_output and p1_output.words:
        stt_first_10 = [
            {"text": w.text, "start": w.start, "end": w.end}
            for w in p1_output.words if w.start <= 10.0
        ]
    elif p1_output and p1_output.segments:
        stt_first_10 = [
            {"text": s.text, "start": s.start, "end": s.end}
            for s in p1_output.segments if s.start <= 10.0
        ]

    # P3 에너지 첫 10초
    energy_first_10: list = []
    if p3_output and p3_output.frames:
        energy_first_10 = [
            {"t": f.timestamp, "edge_diff": round(f.edge_diff, 1), "color_diff": round(f.color_diff, 2)}
            for f in p3_output.frames if f.timestamp <= 10.0
        ]

    # P4 프레임 첫 10초
    frames_first_10: list = []
    if p4_output and p4_output.frames:
        frames_first_10 = [
            {
                "t": f.timestamp,
                "shot_type": f.shot_type,
                "has_product": f.has_product,
                "has_person": f.has_person,
                "description": f.description,
                "texts": [
                    {"content": t.content, "position": t.position, "size": t.size, "emphasis": t.emphasis}
                    for t in f.texts
                ] if f.texts else [],
                # 레거시 호환
                "text_content": f.text_content,
            }
            for f in p4_output.frames if f.timestamp <= 10.0
        ]

    return {
        "stt": stt_first_10,
        "energy": energy_first_10,
        "frames": frames_first_10,
    }


def _fallback_hook(
    p1_output: STTOutput | None,
    p3_output: ExtractOutput | None,
) -> HookJudgment:
    """P3 에너지 기반 기본 훅 판단."""
    hook_end = 3.0  # 기본값
    if p1_output and p1_output.segments:
        first_seg = p1_output.segments[0]
        hook_end = min(first_seg.end, 5.0)
    return HookJudgment(
        hook_end_sec=hook_end,
        script_hook_type=None,
        visual_hook_type="static_talk",
        hook_summary="훅 분석 실패 — 기본값 사용",
        hook_promise="",
        weakness=None,
    )


def _extract_usage(response) -> dict:
    """Gemini response에서 usage_metadata 추출."""
    usage = {"input_tokens": 0, "output_tokens": 0, "model": MODEL}
    meta = getattr(response, "usage_metadata", None)
    if meta:
        usage["input_tokens"] = getattr(meta, "prompt_token_count", 0) or 0
        usage["output_tokens"] = getattr(meta, "candidates_token_count", 0) or 0
    return usage


async def run(
    p1_output: STTOutput | None,
    p3_output: ExtractOutput | None,
    p4_output: ClassifyOutput | None,
    product_name: str = "unknown",
    category: str = "other",
    api_key: str | None = None,
    output_language: str = "ko",
) -> tuple[HookJudgment, dict]:
    """P_HOOK 실행 — 훅 판단."""
    hook_input = _build_hook_input(p1_output, p3_output, p4_output)

    prompt = PROMPT.format(
        stt=json.dumps(hook_input["stt"], ensure_ascii=False, default=str),
        frames=json.dumps(hook_input["frames"], ensure_ascii=False, default=str),
        energy=json.dumps(hook_input["energy"], ensure_ascii=False, default=str),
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
            result = HookJudgment(**parsed)
            logger.info(
                "[P_HOOK] hook_end=%.1f, script=%s, visual=%s",
                result.hook_end_sec,
                result.script_hook_type,
                result.visual_hook_type,
            )
            return result, usage

        except Exception as e:
            if attempt < MAX_RETRIES - 1:
                wait = 2**attempt * 5
                logger.warning(
                    "P_HOOK 재시도 %d/%d (%s), %ds 대기...",
                    attempt + 1, MAX_RETRIES, type(e).__name__, wait,
                )
                await asyncio.sleep(wait)
            else:
                logger.error("P_HOOK 최종 실패 (%d회 시도): %s", MAX_RETRIES, e)
                fallback = _fallback_hook(p1_output, p3_output)
                return fallback, {"input_tokens": 0, "output_tokens": 0, "model": MODEL}

    # unreachable
    fallback = _fallback_hook(p1_output, p3_output)
    return fallback, {"input_tokens": 0, "output_tokens": 0, "model": MODEL}
