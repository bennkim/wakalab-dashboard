"""P14: AUDIENCE — 타겟 오디언스 분석.

전체 RecipeJSON을 기반으로 영상의 타겟 오디언스를 역추론.
스크립트, 소구 포인트, 훅, 제품 정보, 스타일을 종합 분석.
Gemini Flash 1콜.
"""

from __future__ import annotations

import asyncio
import json
import logging
from typing import Any

from google.genai import types

from core.gemini_utils import make_client
from core.schemas.audience import AudienceOutput
from core.schemas.recipe import RecipeJSON

logger = logging.getLogger(__name__)

MODEL = "gemini-2.5-flash"
MAX_OUTPUT_TOKENS = 4096
MAX_RETRIES = 3


# ── Recipe 요약 (토큰 절약) ────────────────────────────────────────────────


def _build_recipe_summary(recipe: RecipeJSON) -> dict:
    """타겟 분석에 필요한 최소한의 recipe 요약."""
    full = recipe.model_dump(mode="json")

    blocks = []
    for i, b in enumerate(full["script"].get("blocks", [])):
        blocks.append({
            "index": i + 1,
            "block_type": b.get("block_type", ""),
            "time_range": b.get("time_range", [0, 0]),
            "text": b.get("text"),
            "summary": b.get("summary"),
        })

    return {
        "identity": {
            k: full["identity"].get(k)
            for k in ("name", "brand", "category_ko", "sub_category_ko", "target_audience")
        },
        "product": {
            "core_selling_point": full["product"].get("core_selling_point", ""),
            "purchase_reasons": full["product"].get("purchase_reasons", []),
            "claim_groups": full["product"].get("claim_groups", []),
            "block_analyses": full["product"].get("block_analyses", []),
        },
        "script": {"blocks": blocks},
        "hook_analysis": {
            "script_hook_type": full.get("hook_analysis", {}).get("script_hook_type"),
            "text_strategies": full.get("hook_analysis", {}).get("text_strategies", []),
        },
        "style": {
            "distribution": full.get("style", {}).get("distribution"),
            "primary": full.get("style", {}).get("primary"),
        },
        "meta": {
            "duration": full["meta"].get("duration"),
            "platform": full["meta"].get("platform"),
            "product_exposure_pct": full["meta"].get("product_exposure_pct", 0),
        },
    }


# ── LLM 프롬프트 ──────────────────────────────────────────────────────────

_LLM_PROMPT = """\
# 역할
당신은 **숏폼 마케팅 영상의 타겟 오디언스를 역추론하는 마케팅 전략가**입니다.
영상의 스크립트, 소구 포인트, 훅 전략, 제품 정보, 연출 스타일을 종합하여
이 영상이 **누구를 겨냥해서 만들어졌는지** 분석합니다.

## Context
- Product: {product_name} ({category_ko} > {sub_category_ko})
- Platform: {platform}
- Duration: {duration}s
- 기존 타겟 추정: {existing_target}
- Output language: {output_language}

## Recipe JSON (summary):
{recipe_json}

## Your Task
위 데이터를 종합 분석하여 **{output_language}**로 JSON 응답.

**분석 관점:**
1. **스크립트 언어**: 어떤 말투/어휘를 쓰는가 → 연령대·성별 추론
2. **소구 포인트**: 어떤 유형의 소구(가격, 감성, 효능 등)를 주로 쓰는가 → 구매 동기 추론
3. **훅 전략**: 첫 장면에서 어떤 자극을 쓰는가 → 타겟의 관심사 추론
4. **제품 카테고리 + 핵심 셀링 포인트**: 어떤 니즈를 해결하는가 → 페인포인트 추론
5. **연출 스타일 + 플랫폼(있으면)**: 콘텐츠 전체 강점/약점 한줄 요약. 플랫폼 정보가 있으면 해당 플랫폼에 적합한지/안 적합한지도 포함
6. **구매 이유/CTA**: 어떤 트리거로 전환을 유도하는가 → 구매 결정 요인

**핵심 원칙:**
- 모든 판단에 영상 데이터 근거를 반드시 포함
- "20~30대 여성" 같은 뻔한 추론이 아니라, 영상 속 단서에서 구체적으로 도출
- 예: "블록 2에서 '직장인 퇴근 후 피로' 언급 → 25~35세 직장인 여성 추정"

{{
  "primary_target": "핵심 타겟 한 줄 요약 (예: '20대 후반~30대 초반 여성, 피부 건조 고민이 있는 직장인')",
  "age_range": [25, 35],
  "gender": "female | male | all",
  "interests": ["관심사 1", "관심사 2", "관심사 3"],
  "pain_points": ["이 타겟이 가진 구체적 고민 1", "고민 2"],
  "purchase_triggers": ["이 영상에서 사용한 구매 유도 요인 1", "요인 2"],
  "effective_keywords": ["이 타겟에게 효과적인 키워드/표현 1", "키워드 2", "키워드 3"],
  "bounce_factors": ["타겟이 이탈하는 상황 1", "이탈 상황 2"],
  "content_summary": "이 영상의 핵심 강점/약점을 한줄로 요약. 플랫폼 정보가 있으면 '틱톡에 적합함 — 빠른 편집과 시각적 전환이 플랫폼 특성에 부합' 같이 플랫폼 적합도도 포함. 플랫폼 정보가 없으면 영상 자체 평가만.",
  "evidence": [
    "블록 N에서 '~' 언급 → 타겟 추론 근거 1",
    "소구 유형 X가 전체의 N%를 차지 → 타겟 추론 근거 2",
    "훅에서 '~' 전략 사용 → 타겟 추론 근거 3"
  ]
}}

## Output Rules
- 영어 필드명/snake_case 절대 노출 금지 — 모든 텍스트는 {output_language} 자연어
- 일반론 금지 — 이 영상 데이터에서만 발견되는 구체적 사실만
- evidence는 반드시 3개 이상, 각각 영상 내 구체적 데이터 인용
- interests는 3~5개, pain_points는 2~4개, purchase_triggers는 2~4개
- effective_keywords는 3~6개 — 영상에서 실제 사용된 표현 + 타겟이 반응할 키워드
- bounce_factors는 2~4개 — 이 타겟이 이탈하는 구체적 상황
"""


# ── LLM 호출 ──────────────────────────────────────────────────────────────


def _extract_usage(response) -> dict:
    usage = {"input_tokens": 0, "output_tokens": 0, "model": MODEL}
    meta = getattr(response, "usage_metadata", None)
    if meta:
        usage["input_tokens"] = getattr(meta, "prompt_token_count", 0) or 0
        usage["output_tokens"] = getattr(meta, "candidates_token_count", 0) or 0
    return usage


async def _call_llm(
    recipe: RecipeJSON,
    api_key: str | None = None,
) -> tuple[dict[str, Any], dict]:
    client = make_client(api_key)
    recipe_summary = _build_recipe_summary(recipe)

    prompt = _LLM_PROMPT.format(
        category_ko=recipe.identity.category_ko,
        sub_category_ko=recipe.identity.sub_category_ko,
        product_name=recipe.product.name or "알 수 없음",
        platform=recipe.meta.platform.value if hasattr(recipe.meta.platform, "value") else str(recipe.meta.platform),
        duration=recipe.meta.duration,
        existing_target=recipe.identity.target_audience or "없음",
        output_language=recipe.meta.output_language or "ko",
        recipe_json=json.dumps(recipe_summary, ensure_ascii=False, indent=2),
    )

    for attempt in range(MAX_RETRIES):
        try:
            response = await client.aio.models.generate_content(
                model=MODEL,
                contents=[types.Part.from_text(text=prompt)],
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema={
                        "type": "OBJECT",
                        "properties": {
                            "primary_target": {"type": "STRING"},
                            "age_range": {
                                "type": "ARRAY",
                                "items": {"type": "INTEGER"},
                            },
                            "gender": {"type": "STRING"},
                            "interests": {
                                "type": "ARRAY",
                                "items": {"type": "STRING"},
                            },
                            "pain_points": {
                                "type": "ARRAY",
                                "items": {"type": "STRING"},
                            },
                            "purchase_triggers": {
                                "type": "ARRAY",
                                "items": {"type": "STRING"},
                            },
                            "effective_keywords": {
                                "type": "ARRAY",
                                "items": {"type": "STRING"},
                            },
                            "bounce_factors": {
                                "type": "ARRAY",
                                "items": {"type": "STRING"},
                            },
                            "content_summary": {"type": "STRING"},
                            "evidence": {
                                "type": "ARRAY",
                                "items": {"type": "STRING"},
                            },
                        },
                        "required": [
                            "primary_target", "age_range", "gender",
                            "interests", "pain_points", "purchase_triggers",
                            "effective_keywords", "bounce_factors",
                            "content_summary", "evidence",
                        ],
                    },
                    max_output_tokens=MAX_OUTPUT_TOKENS,
                    temperature=0,
                ),
            )
            candidates = getattr(response, "candidates", None)
            if candidates and len(candidates) > 0:
                finish_reason = getattr(candidates[0], "finish_reason", None)
                fr_name = getattr(finish_reason, "name", str(finish_reason))
                if fr_name == "MAX_TOKENS":
                    if attempt < MAX_RETRIES - 1:
                        logger.warning(
                            "P14 AUDIENCE truncated (MAX_TOKENS), 즉시 재시도 %d/%d",
                            attempt + 1, MAX_RETRIES,
                        )
                        continue
                    else:
                        raise RuntimeError("P14 AUDIENCE 실패: 응답이 MAX_TOKENS로 잘림")
            return json.loads(response.text), _extract_usage(response)
        except RuntimeError:
            raise
        except Exception as e:
            wait = 2**attempt * 5
            if attempt < MAX_RETRIES - 1:
                logger.warning(
                    "P14 AUDIENCE 재시도 %d/%d (%s), %ds 대기...",
                    attempt + 1, MAX_RETRIES, type(e).__name__, wait,
                )
                await asyncio.sleep(wait)
            else:
                raise RuntimeError(
                    f"P14 AUDIENCE 실패 ({MAX_RETRIES}회 시도): {e}"
                ) from e
    raise RuntimeError("P14 AUDIENCE 실패")


# ── 조립 ──────────────────────────────────────────────────────────────────


async def run(
    recipe: RecipeJSON,
    api_key: str | None = None,
) -> tuple[AudienceOutput, dict]:
    """P14 실행: recipe_json → AudienceOutput.

    Args:
        recipe: P12 빌드 + P13 평가 완료된 RecipeJSON
        api_key: Gemini API key (None이면 환경변수)

    Returns:
        (AudienceOutput, usage_dict)
    """
    logger.info("P14 AUDIENCE 시작")

    llm_result, usage = await _call_llm(recipe, api_key)
    logger.info("LLM 타겟 분석 완료")

    output = AudienceOutput(
        primary_target=llm_result.get("primary_target", ""),
        age_range=llm_result.get("age_range", []),
        gender=llm_result.get("gender", ""),
        interests=llm_result.get("interests", []),
        pain_points=llm_result.get("pain_points", []),
        purchase_triggers=llm_result.get("purchase_triggers", []),
        effective_keywords=llm_result.get("effective_keywords", []),
        bounce_factors=llm_result.get("bounce_factors", []),
        content_summary=llm_result.get("content_summary", ""),
        evidence=llm_result.get("evidence", []),
    )

    logger.info("P14 AUDIENCE 완료")
    return output, usage
