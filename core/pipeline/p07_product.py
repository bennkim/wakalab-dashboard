"""P7: PRODUCT — 블록별 영상 강조 분석 + 소구 그루핑.

P10 블록 단위로 영상이 뭘 강조하는지 분석하고,
전체 소구를 그룹핑하여 핵심 셀링 포인트를 도출한다.
P7.5(소구 그루핑)과 P8(시각 스타일)을 흡수.
"""

from __future__ import annotations

import asyncio
import json
import logging
from pathlib import Path

from google.genai import types

from core.gemini_utils import make_client, upload_video
from core.schemas.pipeline import ProductOutput, ScanOutput, ScriptOutput, STTOutput

logger = logging.getLogger(__name__)

MODEL = "gemini-2.5-flash"
MAX_RETRIES = 3


LANGUAGE_RULES_TEMPLATE = """## Language Rules
- Enum/key values: ALWAYS English (e.g., "food", "hook", "fomo")
- Product name & brand: Keep ORIGINAL as spoken/shown in video
- STT transcript references: Keep ORIGINAL language
- All descriptions, reasons, analyses, explanations: Write in {output_language}
- visual_emphasis: MUST be in {output_language} (절대 영어 금지 — 한국어 분석이면 한국어로)"""


def _fmt_time(seconds: float) -> str:
    """초 → 'M:SS' 형식."""
    m = int(seconds) // 60
    s = int(seconds) % 60
    return f"{m}:{s:02d}"


def _build_prompt(
    stt_output: STTOutput | None,
    scan_output: ScanOutput | None,
    script_output: ScriptOutput | None,
    scene_boundaries: list[list[float]] | None = None,
    output_language: str = "ko",
) -> str:
    """P7 프롬프트 생성 — 블록 기반 or 씬 기반."""
    product_name = "unknown"
    product_brand = "unknown"
    category = "other"
    sub_category = "other"
    narration_type = "none"
    stt_transcript = ""

    if scan_output:
        product_name = scan_output.product.name or "unknown"
        product_brand = scan_output.product.brand or "unknown"
        category = scan_output.product.category
        sub_category = scan_output.product.sub_category

    if stt_output:
        narration_type = stt_output.narration_type
        stt_transcript = stt_output.full_text

    language_rules = LANGUAGE_RULES_TEMPLATE.format(output_language=output_language)

    # 블록 기반 (대본 있는 경우)
    has_blocks = script_output and script_output.blocks and len(script_output.blocks) > 0
    if has_blocks:
        block_lines = []
        for i, block in enumerate(script_output.blocks):
            tr = block.time_range
            block_lines.append(
                f"Block {i}: {_fmt_time(tr[0])}-{_fmt_time(tr[1])} | \"{block.text[:80]}\" | summary: {block.summary}"
            )
        segments_text = "\n".join(block_lines)
        segment_instruction = f"""## Script Blocks (from P10 — analyze EACH block):
{segments_text}

For EACH block above, analyze:
1. visual_emphasis: 이 구간에서 영상이 시각적으로 무엇을 보여주는지 1-2문장으로 (반드시 output_language로 작성)
2. script_visual_relation: How does the visual relate to the script? (reinforces/contrasts/unrelated)
3. claims: Product features/claims shown or mentioned in this segment"""
    else:
        # 씬 기반 (대본 없는 경우)
        if scene_boundaries:
            scene_lines = []
            for i, (start, end) in enumerate(scene_boundaries):
                scene_lines.append(f"Scene {i}: {_fmt_time(start)}-{_fmt_time(end)}")
            segments_text = "\n".join(scene_lines)
        else:
            segments_text = "No scene boundaries available — analyze the full video as one segment."
        segment_instruction = f"""## Scene Boundaries (no script — analyze by visual scenes):
{segments_text}

For EACH scene above, analyze:
1. visual_emphasis: 이 구간에서 영상이 시각적으로 무엇을 보여주는지 1-2문장으로 (반드시 output_language로 작성)
2. script_visual_relation: "" (empty — no script)
3. claims: Product features/claims shown in this segment"""

    return f"""당신은 숏폼 마케팅 영상에서 제품 소구점을 정리하는 동료 마케터입니다.
콘텐츠 마케터(기획·연출)와 퍼포먼스 마케터(전환·운영) 양쪽 관점을 가지며,
영상 전체를 꼼꼼히 본 뒤 시청자가 어떤 메시지에 반응할지 솔직하게 정리합니다.
claim 텍스트는 보고서 톤이 아니라 자연스러운 한국어 한 문장으로 작성합니다.

## Video Context
- Product: {product_name} ({product_brand})
- Category: {category} > {sub_category}
- Narration type: {narration_type}
- Full transcript: {stt_transcript[:500]}

{segment_instruction}

## Claim Classification (for each claim in each block):
- type: composition / function / experience / trust / value / comparison / emotion
- sub_type: (see P7 detailed taxonomy)
- level: Claim Level (소구 구체성) — category (카테고리 레벨, 누구나 할 수 있는 말) / product (제품 차별화, 이 제품만의 것) / proof (증거/권위) / offer (오퍼/프로모션) / urgency (긴급성/FOMO)
- appeal_direction: Appeal Direction (소구 프레이밍) — advantage (장점 강조) / differentiation (차별화) / risk_removal (위험 제거) / authority (전문가/인증) / specific_result (구체적 결과) / experience (사용 경험/감각) / urgency_trigger (긴급성 유발) / value_deal (가성비/혜택) / spec (스펙/수치) / social_validation (다른 사람도 선택)
- objectivity: fact / function / experience
- strategy: experience_shift / loss_aversion / info_preempt / social_evidence / price_anchor / null

## After analyzing all blocks, also provide:
1. claim_groups: Group similar claims across all blocks (3-6 groups).
   Each group: {{"group_id": "g1", "theme": "group name", "core_message": "one sentence", "type": "value", "mention_count": N}}
2. core_selling_point: One sentence summarizing the video's key selling point.
   - If the video features MULTIPLE products (e.g., "3 new snacks from CU"), summarize all products together (e.g., "CU's 3 new snacks each surprise with unexpected flavor profiles and unique textures").
   - Do NOT pick just one product; capture the overall message of the video.
3. purchase_reasons: 3-5 items "core message (claim type)"

{language_rules}

Response (JSON only):
{{
  "block_analyses": [
    {{
      "block_index": 0,
      "time_range": [0, 5],
      "visual_emphasis": "제품 패키지 클로즈업이 보이고, 브랜드 로고가 강조됩니다.",
      "script_visual_relation": "reinforces",
      "claims": [
        {{"type": "composition", "sub_type": "ingredient", "level": "product", "appeal_direction": "advantage", "claim": "...", "evidence": "...", "objectivity": "fact", "strategy": "info_preempt"}}
      ]
    }}
  ],
  "claim_groups": [...],
  "core_selling_point": "...",
  "purchase_reasons": [...]
}}"""


def _extract_usage(response) -> dict:
    """Gemini response에서 usage_metadata 추출."""
    usage = {"input_tokens": 0, "output_tokens": 0, "model": MODEL}
    meta = getattr(response, "usage_metadata", None)
    if meta:
        usage["input_tokens"] = getattr(meta, "prompt_token_count", 0) or 0
        usage["output_tokens"] = getattr(meta, "candidates_token_count", 0) or 0
    return usage


async def run(
    video_path: str,
    output_dir: str,
    stt_output: STTOutput | None = None,
    scan_output: ScanOutput | None = None,
    script_output: ScriptOutput | None = None,
    api_key: str | None = None,
    output_language: str = "ko",
) -> tuple[ProductOutput, dict]:
    """P7 PRODUCT 실행.

    Args:
        video_path: 영상 파일 경로
        output_dir: 결과 저장 디렉토리
        stt_output: P1 STT 결과
        scan_output: P2 SCAN 결과
        script_output: P10 ScriptOutput (블록 단위 분석용)
        api_key: Gemini API 키
        output_language: 출력 언어

    Returns:
        (ProductOutput, usage_dict)
    """
    client = make_client(api_key)

    # 영상 업로드 (캐시 재사용)
    uploaded = upload_video(video_path, client=client)

    # 프롬프트 생성
    prompt = _build_prompt(stt_output, scan_output, script_output, output_language=output_language)

    # Gemini 호출
    result, usage = await _call_gemini(client, uploaded, prompt)

    # 결과 저장
    out_dir = Path(output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "p07_product.json"
    out_path.write_text(result.model_dump_json(indent=2), encoding="utf-8")
    logger.info("P7 결과 저장: %s", out_path)

    return result, usage


async def _call_gemini(
    client, uploaded_file: types.File, prompt: str
) -> tuple[ProductOutput, dict]:
    """Gemini API 호출 + 재시도."""
    for attempt in range(MAX_RETRIES):
        try:
            response = await client.aio.models.generate_content(
                model=MODEL,
                contents=[
                    types.Part.from_uri(
                        file_uri=uploaded_file.uri,
                        mime_type=uploaded_file.mime_type,
                    ),
                    types.Part.from_text(text=prompt),
                ],
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema={
                        "type": "OBJECT",
                        "properties": {
                            "block_analyses": {
                                "type": "ARRAY",
                                "items": {
                                    "type": "OBJECT",
                                    "properties": {
                                        "block_index": {"type": "INTEGER"},
                                        "time_range": {"type": "ARRAY", "items": {"type": "NUMBER"}},
                                        "visual_emphasis": {"type": "STRING"},
                                        "script_visual_relation": {"type": "STRING"},
                                        "claims": {
                                            "type": "ARRAY",
                                            "items": {
                                                "type": "OBJECT",
                                                "properties": {
                                                    "type": {"type": "STRING"},
                                                    "claim": {"type": "STRING"},
                                                    "evidence": {"type": "STRING"},
                                                    "objectivity": {"type": "STRING"},
                                                    "strategy": {"type": "STRING"},
                                                    "level": {"type": "STRING"},
                                                    "appeal_direction": {"type": "STRING"},
                                                },
                                                "required": ["type", "claim"],
                                            },
                                        },
                                    },
                                    "required": ["block_index", "visual_emphasis", "claims"],
                                },
                            },
                            "claim_groups": {
                                "type": "ARRAY",
                                "items": {
                                    "type": "OBJECT",
                                    "properties": {
                                        "group_id": {"type": "STRING"},
                                        "theme": {"type": "STRING"},
                                        "core_message": {"type": "STRING"},
                                        "type": {"type": "STRING"},
                                        "mention_count": {"type": "INTEGER"},
                                    },
                                },
                            },
                            "core_selling_point": {"type": "STRING"},
                            "purchase_reasons": {"type": "ARRAY", "items": {"type": "STRING"}},
                        },
                        "required": ["block_analyses", "claim_groups", "core_selling_point"],
                    },
                    temperature=0,
                ),
            )
            data = json.loads(response.text)
            return ProductOutput.model_validate(data), _extract_usage(response)
        except Exception as e:
            wait = 2**attempt * 5
            if attempt < MAX_RETRIES - 1:
                logger.warning(
                    "P7 PRODUCT 재시도 %d/%d (%s), %ds 대기...",
                    attempt + 1,
                    MAX_RETRIES,
                    type(e).__name__,
                    wait,
                )
                await asyncio.sleep(wait)
            else:
                raise RuntimeError(
                    f"P7 PRODUCT 실패 ({MAX_RETRIES}회 시도): {e}"
                ) from e
    # unreachable
    raise RuntimeError("P7 PRODUCT 실패")
