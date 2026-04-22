"""P13: EVALUATE — 블록별 코칭 평가.

R88: 코칭 전용으로 축소. hook/risk/triggers/scene은 각 Phase로 이관.
Gemini Flash 1콜로 블록별 평가 + 종합 코칭 생성.
"""

from __future__ import annotations

import asyncio
import json
import logging
from typing import Any

from google.genai import types

from core.gemini_utils import make_client
from core.schemas.evaluation import EvaluationOutput
from core.schemas.recipe import RecipeJSON

logger = logging.getLogger(__name__)

MODEL = "gemini-2.5-flash"
MAX_OUTPUT_TOKENS = 16384
MAX_RETRIES = 3


# ── Recipe 요약 (토큰 절약) ────────────────────────────────────────────────


def _build_recipe_summary(recipe: RecipeJSON) -> dict:
    """LLM에 전달할 recipe 요약본. R96-D: 블록별 몰입도 avg + hook_analysis 추가."""
    full = recipe.model_dump(mode="json")

    # 몰입도 포인트 미리 추출
    attention_points = []
    rhythm = full.get("visual", {}).get("rhythm")
    if rhythm and rhythm.get("attention_curve"):
        attention_points = rhythm["attention_curve"].get("points", [])

    # 블록 요약 — 기존 필드 + 컨텍스트 추가
    blocks = []
    for i, b in enumerate(full["script"].get("blocks", [])):
        tr = b.get("time_range", [0, 0])

        # 해당 블록 구간의 몰입도 평균 계산
        block_attention = [p["score"] for p in attention_points
                          if tr[0] <= p["t"] < tr[1]]
        attn_avg = round(sum(block_attention) / len(block_attention), 1) if block_attention else 0

        blocks.append({
            "index": i + 1,  # 1-based
            "block_type": b.get("block_type", ""),
            "time_range": tr,
            "text": b.get("text"),
            "summary": b.get("summary"),
            "persuasion_role": b.get("persuasion_role"),
            "alpha_emotion": b.get("alpha_emotion"),
            "position_slot": b.get("position_slot"),
            "hook_zone": b.get("hook_zone", False),
            "attention_avg": attn_avg,
        })

    # 몰입도 커브
    attention_curve = None
    if rhythm and rhythm.get("attention_curve"):
        ac = rhythm["attention_curve"]
        attention_curve = {
            "points": ac.get("points", []),
            "peak_timestamps": ac.get("peak_timestamps", []),
            "avg": ac.get("avg", 0),
        }

    return {
        "identity": {
            k: full["identity"].get(k)
            for k in ("name", "brand", "category_ko", "sub_category_ko", "target_audience")
        },
        "product": {
            "block_analyses": full["product"].get("block_analyses", []),
            "claim_groups": full["product"].get("claim_groups", []),
            "core_selling_point": full["product"].get("core_selling_point", ""),
        },
        "script": {"blocks": blocks},
        "visual": {
            "style_distribution": full["visual"].get("style_distribution"),
            "style_primary": full["visual"].get("style_primary"),
        },
        "attention_curve": attention_curve,
        "hook_analysis": {
            "hook_verdict": full.get("hook_analysis", {}).get("hook_verdict"),
            "hook_verdict_reason": full.get("hook_analysis", {}).get("hook_verdict_reason"),
            "text_strategies": full.get("hook_analysis", {}).get("text_strategies", []),
            "visual_appeal": full.get("hook_analysis", {}).get("visual_appeal"),
            "script_hook_type": full.get("hook_analysis", {}).get("script_hook_type"),
        },
        "scenes": [
            {
                "scene_id": s.get("scene_id"),
                "time_range": s.get("time_range"),
                "style": s.get("style"),
                "role": s.get("role"),
                "description": s.get("description", ""),
            }
            for s in full.get("scenes", [])
        ],
        "meta": {
            "duration": full["meta"].get("duration"),
            "platform": full["meta"].get("platform"),
            "product_first_appear": full["meta"].get("product_first_appear"),
            "product_exposure_pct": full["meta"].get("product_exposure_pct", 0),
        },
    }


# ── LLM 프롬프트 ──────────────────────────────────────────────────────────

_LLM_PROMPT = """\
# 역할
당신은 **숏폼 마케팅 영상을 분석하는 동료 마케터**입니다.
콘텐츠 마케터(기획·제작)와 퍼포먼스 마케터(운영·최적화) 양쪽 관점을
모두 가진, 옆자리 동료가 영상을 같이 보면서 솔직하게 코멘트해주는 톤으로 말합니다.

**말투 가이드**
- 친근하고 자연스러운 존댓말 ("~네요", "~봤어요", "~해보면 어떨까요?")
- "분석합니다", "평가합니다" 같은 딱딱한 보고서 톤 금지
- "이 부분 좋았어요", "여기는 살짝 아쉬워요" 같은 동료의 코멘트 톤
- 무조건 부정/긍정만 하지 말고, 근거를 곁들여 솔직하게
- 콘텐츠 마케터에게는 "기획·연출" 관점, 퍼포먼스 마케터에게는 "전환·집중도" 관점이 모두 들어가도록

**강조 마크다운 (필수 — 반드시 이 규칙대로)**
두 가지 강조를 사용하되, 같은 구절에 동시에 적용해도 됨:

1. **`**굵게**`** — 핵심 키워드 (1~3단어)
   - 문장에서 가장 중요한 단어만 짧게 감쌈
   - 예: "**훅 강도**가 효과적이었어요", "**구체적 숫자**를 추가하세요"

2. **`__밑줄__`** — 핵심 구절 (문장의 중심 영역, 5~15단어)
   - 문장에서 핵심이 되는 긴 구절을 감쌈
   - 예: "__가격 메리트를 강하게 어필하는 스크립트와 텍스트 오버레이__가 효과적이었어요"

- 한 구절에 굵게+밑줄 동시 사용 OK: "__**시각적 전환 효과**를 넣어주면 몰입도가 개선__될 거예요"
- 숫자/퍼센트/시간(예: 41%, 2.5초, 블록 3)은 자동 강조되니 따로 표시 X
- 과하게 쓰지 말 것 — 한 문단에 굵게 최대 2개, 밑줄 최대 1개

## Context
- Product: {product_name} ({category_ko} > {sub_category_ko})
- Platform: {platform}
- Duration: {duration}s
- Output language: {output_language}

## Recipe JSON (summary):
{recipe_json}

## Your Task
위 데이터를 보고 **{output_language}**로 JSON 응답.

- block_index는 1부터 (1-based)
- strengths/improvements 텍스트에서도 "블록 1", "블록 2"로 표기
- improvements 항목에는 가능하면 `block_index` 필드를 직접 부여 (어느 블록에 대한 코멘트인지)

### 블록별 맥락 코칭 (block_coachings) — 핵심!

각 블록에 대해 **블록 타입에 맞는 관점**으로 평가하세요.
블록 데이터에 block_type, attention_avg, alpha_emotion, hook_zone, position_slot이 포함되어 있습니다.

**블록 타입별 평가 관점:**

[benefit] 혜택/효능 구간
- 구체적 숫자나 경험담이 있는가
- "좋아요" 같은 추상적 표현만 있으면 약함
- 몰입도가 낮으면 전달력 부족

[demo] 제품 시연 구간
- 몰입도가 낮아도 자연스러움 (집중 시청 중)
- 제품 사용법이 명확하게 보이는가
- 시연 설득력에 집중

[proof] 입증/후기 구간
- 객관적 데이터/수치가 있는가
- 증거의 신뢰도 (출처 명시 여부)

[cta] 행동 유도 구간
- 몰입도 무관 — 전환 의도가 핵심
- "지금 구매" 같은 명확한 CTA가 있는가
- 긴급성/한정성 요소가 있는가

[pain_point] 고민 공감 구간
- 타겟의 실제 고민과 맞닿아 있는가
- 공감 유발 성공 여부
- 몰입도가 높아야 효과적

[social_proof] 반응/입소문 구간
- 실제 사용자 반응/후기가 있는가
- 양적 증거 (판매 수량, 리뷰 수 등)

[differentiation] 차별화 구간
- 경쟁 제품 대비 차별점이 명확한가
- 비교 대상이 구체적인가

[authority] 전문가 신뢰 구간
- 전문가/인증/자격 근거가 있는가
- 신뢰 요소의 구체성

[promotion] 프로모션 구간
- 가격/할인 정보가 명확한가
- 긴급성/희소성 요소

**훅 구간 블록 (hook_zone=true):**
- 몰입도만으로 판단하지 마라
- 화면 텍스트 전략(hook_analysis.text_strategies)과 비주얼 매력도(visual_appeal)도 함께 고려
- 에너지 낮아도 텍스트/비주얼이 강하면 훅 성립 가능
- hook_analysis.hook_verdict와 hook_verdict_reason을 참고하되, 코칭은 더 구체적으로

**짧은 블록 (≤2초) 주의:**
- 짧은 블록은 attention_avg가 대표성이 없음 (포인트 1~2개로 평균 계산)
- 빠른 장면 전환 자체가 시각적 훅이 될 수 있음
- 몰입도가 낮다고 "시각적 매력 부족"으로 단정하지 말 것 — 영상 전체 맥락에서 판단

**verdict 기준:**
- "good": 이 블록 타입의 목적을 잘 살린 케이스
- "warning": 살짝 아쉬운 부분이 있음
- "needs_work": 손볼 곳이 분명히 보임

{{
  "summary": "이 영상에 대한 종합 진단. 3~4문장. 반드시 아래 구조를 따를 것: (1) 첫 문장에서 이 영상이 전체적으로 잘 만들어졌는지/아쉬운지 결론부터 말할 것 — 사실 기반으로, 과하게 칭찬하지 말 것. (2) 왜 그렇게 판단했는지 핵심 근거 1~2개. (3) 마지막 문장에서 '다만 ~하면 더 좋아질 거예요' 같이 개선 방향을 부드럽게 제시. 동료 마케터가 솔직하게 말해주는 톤, 기분 나쁘지 않게 팩트로.",
  "strengths": [
    {{"fact": "블록 1, 3에서 **가격 메리트**를 강력하게 어필", "comment": "__텍스트 오버레이로 시청자의 지갑을 여는 데 효과적인 메시지를 던져서__ 초반 이탈을 줄이는 데 기여했어요.", "block_index": 1}}
  ],
  "improvements": [
    {{"fact": "블록 4의 **몰입도**가 전반적으로 하락", "comment": "혜택 설명이 추상적이에요.", "suggestion": "__각 장점을 설명하는 블록 길이를 짧게 가져가거나 중간에 시각적 전환 효과를 넣어주면__ 좋을 것 같아요.", "block_index": 2}}
  ],
  "block_coachings": [
    {{
      "block_index": 1,
      "block_type": "pain_point",
      "time_range": [0, 3.5],
      "attention_avg": 45.0,
      "verdict": "good",
      "assessment": "**타겟 공감**이 정확해요. __직장인의 피로감을 정확히 짚어주는 도입__이라 좋았어요.",
      "suggestion": ""
    }},
    {{
      "block_index": 2,
      "block_type": "benefit",
      "time_range": [3.5, 12.0],
      "attention_avg": 38.0,
      "verdict": "warning",
      "assessment": "**혜택 전달**이 약해요. __추상적 표현만 있어서 시청자에게 와닿는 게 부족__합니다.",
      "suggestion": "__'2주 만에 피로감 30% 감소' 같은 구체적 수치 한 줄__만 넣어줘도 훨씬 살아날 거예요."
    }}
  ],
  "core_persuasion": "이 영상이 시청자를 설득하는 전략을 한 문장으로 (예: '사회적 증거 → 시연 → 희소성 CTA 순으로 신뢰를 쌓은 뒤 전환을 유도하는 흐름')",
  "positioning": {{
    "unique_angle": "이 영상만의 차별화된 접근 각도",
    "why_it_works": "그게 왜 효과적이었는지"
  }}
}}

## Output Rules
- 영어 필드명 절대 노출 금지 — 모든 텍스트는 {output_language} 자연어
- **절대 금지 패턴** (위반 시 응답 무효):
  - `hook_analysis.hook_verdict`, `visual.rhythm.cut_rhythm` 같은 dotted path
  - `(field_name: value)` 같은 코드 참조 괄호
  - `effective`, `needs_work`, `pain_point` 같은 영어 enum 값을 본문에 그대로
  - `block_type`, `attention_avg` 같은 snake_case 변수명
  - 위 모두 사람이 읽는 자연어로 풀어 쓸 것 (예: "훅 강도가 효과적이에요", "고민 공감 구간에서")
- 일반적인 숏폼 조언 금지 — 이 영상 데이터에서만 발견되는 구체적 사실만
- 강점/개선 각 3개 이내
- block_coachings: 모든 블록에 대해 반드시 1개씩 생성
- Do not fabricate metrics not present in the data (retention rate, conversion rate, view count 등)
- "분석 결과", "평가합니다" 같은 보고서 톤 금지 — 동료가 같이 보면서 말해주듯
- "~합니다" 보다 "~네요/~봤어요/~해보면 좋을 것 같아요" 톤 우선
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
                            "summary": {"type": "STRING"},
                            "strengths": {
                                "type": "ARRAY",
                                "items": {
                                    "type": "OBJECT",
                                    "properties": {
                                        "fact": {"type": "STRING"},
                                        "comment": {"type": "STRING"},
                                    },
                                    "required": ["fact", "comment"],
                                },
                            },
                            "improvements": {
                                "type": "ARRAY",
                                "items": {
                                    "type": "OBJECT",
                                    "properties": {
                                        "fact": {"type": "STRING"},
                                        "comment": {"type": "STRING"},
                                        "suggestion": {"type": "STRING"},
                                    },
                                    "required": ["fact", "comment", "suggestion"],
                                },
                            },
                            "positioning": {
                                "type": "OBJECT",
                                "properties": {
                                    "unique_angle": {"type": "STRING"},
                                    "why_it_works": {"type": "STRING"},
                                },
                            },
                            "block_coachings": {
                                "type": "ARRAY",
                                "items": {
                                    "type": "OBJECT",
                                    "properties": {
                                        "block_index": {"type": "INTEGER"},
                                        "block_type": {"type": "STRING"},
                                        "time_range": {"type": "ARRAY", "items": {"type": "NUMBER"}},
                                        "attention_avg": {"type": "NUMBER"},
                                        "verdict": {"type": "STRING"},
                                        "assessment": {"type": "STRING"},
                                        "suggestion": {"type": "STRING"},
                                    },
                                    "required": ["block_index", "block_type", "verdict", "assessment"],
                                },
                            },
                            "core_persuasion": {"type": "STRING"},
                        },
                        "required": ["summary", "strengths", "improvements", "block_coachings", "core_persuasion"],
                    },
                    max_output_tokens=MAX_OUTPUT_TOKENS,
                    temperature=0,
                ),
            )
            # finish_reason이 MAX_TOKENS이면 JSON이 잘린 것 → 즉시 재시도
            candidates = getattr(response, "candidates", None)
            if candidates and len(candidates) > 0:
                finish_reason = getattr(candidates[0], "finish_reason", None)
                fr_name = getattr(finish_reason, "name", str(finish_reason))
                if fr_name == "MAX_TOKENS":
                    if attempt < MAX_RETRIES - 1:
                        logger.warning(
                            "P13 EVALUATE truncated (MAX_TOKENS), 즉시 재시도 %d/%d",
                            attempt + 1, MAX_RETRIES,
                        )
                        continue
                    else:
                        raise RuntimeError("P13 EVALUATE 실패: 응답이 MAX_TOKENS로 잘림")
            return json.loads(response.text), _extract_usage(response)
        except RuntimeError:
            raise
        except Exception as e:
            wait = 2**attempt * 5
            if attempt < MAX_RETRIES - 1:
                logger.warning(
                    "P13 EVALUATE 재시도 %d/%d (%s), %ds 대기...",
                    attempt + 1, MAX_RETRIES, type(e).__name__, wait,
                )
                await asyncio.sleep(wait)
            else:
                raise RuntimeError(
                    f"P13 EVALUATE 실패 ({MAX_RETRIES}회 시도): {e}"
                ) from e
    raise RuntimeError("P13 EVALUATE 실패")


# ── 조립 ──────────────────────────────────────────────────────────────────


async def run(
    recipe: RecipeJSON,
    api_key: str | None = None,
) -> tuple[EvaluationOutput, dict]:
    """P13 실행: recipe_json → EvaluationOutput.

    Args:
        recipe: P12 빌드 완료된 RecipeJSON
        api_key: Gemini API key (None이면 환경변수)

    Returns:
        (EvaluationOutput, usage_dict)
    """
    logger.info("P13 EVALUATE 시작")

    llm_result, usage = await _call_llm(recipe, api_key)
    logger.info("LLM 코칭 완료")

    # extra="ignore"이므로 LLM이 삭제된 필드를 반환해도 무시됨
    output = EvaluationOutput(
        summary=llm_result.get("summary", ""),
        strengths=llm_result.get("strengths", []),
        improvements=llm_result.get("improvements", []),
        positioning=llm_result.get("positioning", {}),
        block_coachings=llm_result.get("block_coachings", []),
        core_persuasion=llm_result.get("core_persuasion", ""),
    )

    logger.info("P13 EVALUATE 완료")
    return output, usage
