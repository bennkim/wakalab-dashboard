"""P10: SCRIPT — word/segment 기반 그룹핑 + 내용 분석.

P1 STT words(우선) 또는 segments를 번호 매긴 텍스트로 Gemini에 보내고,
groups[] 응답을 받아 ScriptBlock 목록으로 변환한다.
"""

from __future__ import annotations

import asyncio
import json
import logging
from pathlib import Path

from google.genai import types

from core.gemini_utils import make_client
from core.schemas.pipeline import ScriptOutput, STTOutput

logger = logging.getLogger(__name__)

MODEL = "gemini-2.5-flash"
MAX_RETRIES = 3

from core.pipeline.p10_prompts import (
    LANGUAGE_RULES_TEMPLATE,
    PROMPT_TEMPLATE,
    PROMPT_TEMPLATE_WORD,
    RESPONSE_EXAMPLE,
    RESPONSE_EXAMPLE_WORD,
)


# ── Segment 기반 (fallback) ──────────────────────────────────────────────────


def _format_segments(stt_output: STTOutput) -> str:
    """STT segments를 번호 + 시간 + 텍스트로 변환."""
    return "\n".join(
        f"[{i}] ({seg.start:.1f}~{seg.end:.1f}s) {seg.text}"
        for i, seg in enumerate(stt_output.segments)
    )


def _groups_to_blocks(groups: list[dict], stt_output: STTOutput) -> list[dict]:
    """Segment-level 그룹핑 결과 → ScriptBlock 목록 변환."""
    blocks = []
    for group in groups:
        seg_indices = group["segments"]
        segs = [stt_output.segments[i] for i in seg_indices]
        alpha = group.get("alpha") or {}
        block_dict = {
            "text": " ".join(s.text for s in segs),
            "time_range": [segs[0].start, segs[-1].end],
            "summary": group.get("summary", ""),
            "persuasion_role": group.get("persuasion_role", ""),
            "technique": "",  # deprecated
            "segment_indices": seg_indices,
            "word_indices": [],
            "block_type": group.get("block_type", ""),
            "alpha_emotion": alpha.get("emotion"),
            "alpha_structure": alpha.get("structure"),
            "alpha_connection": alpha.get("connection"),
        }
        if len(blocks) == 0:
            block_dict["script_hook_type"] = group.get("script_hook_type")
        blocks.append(block_dict)
    return blocks


def _validate_groups(groups: list[dict], total_segments: int) -> bool:
    """그룹핑 검증: 연속성, 완전성, 비중복."""
    all_indices = []
    for g in groups:
        indices = g.get("segments", [])
        if not indices:
            return False
        for j in range(1, len(indices)):
            if indices[j] != indices[j - 1] + 1:
                return False
        all_indices.extend(indices)
    return sorted(all_indices) == list(range(total_segments))


def _fallback_single_block(stt_output: STTOutput) -> list[dict]:
    """Validation 실패 시 전체를 1블록으로 폴백."""
    if not stt_output.segments:
        return []
    return [{
        "text": " ".join(s.text for s in stt_output.segments),
        "time_range": [stt_output.segments[0].start, stt_output.segments[-1].end],
        "summary": "",
        "persuasion_role": "",
        "technique": "",
        "segment_indices": list(range(len(stt_output.segments))),
        "word_indices": [],
        "block_type": "",
        "alpha_emotion": None,
        "alpha_structure": None,
        "alpha_connection": None,
    }]


# ── Word-level (primary) ─────────────────────────────────────────────────────


def _format_words(stt_output: STTOutput) -> str:
    """STT words를 번호 + 시간 + 텍스트로 변환."""
    return "\n".join(
        f"[{i}] ({w.start:.1f}~{w.end:.1f}s) {w.text}"
        for i, w in enumerate(stt_output.words)
    )


def _format_input(stt_output: STTOutput) -> tuple[str, bool]:
    """words 있으면 word-level, 없으면 segment-level. (formatted_text, is_word_level) 반환."""
    if stt_output.words:
        return _format_words(stt_output), True
    return _format_segments(stt_output), False


def _groups_to_blocks_word(groups: list[dict], stt_output: STTOutput) -> list[dict]:
    """Word-level 그룹핑 결과 → ScriptBlock 목록 변환."""
    blocks = []
    for group in groups:
        word_indices = group.get("words", [])
        if not word_indices:
            continue
        max_idx = len(stt_output.words) - 1
        valid_indices = [i for i in word_indices if 0 <= i <= max_idx]
        if not valid_indices:
            continue
        words = [stt_output.words[i] for i in valid_indices]
        alpha = group.get("alpha") or {}
        block_dict = {
            "text": " ".join(w.text for w in words),
            "time_range": [words[0].start, words[-1].end],
            "summary": group.get("summary", ""),
            "persuasion_role": group.get("persuasion_role", ""),
            "technique": "",  # deprecated — 빈 문자열 (하위 호환)
            "segment_indices": [],
            "word_indices": valid_indices,
            "block_type": group.get("block_type", ""),
            "alpha_emotion": alpha.get("emotion"),
            "alpha_structure": alpha.get("structure"),
            "alpha_connection": alpha.get("connection"),
        }
        if len(blocks) == 0:
            block_dict["script_hook_type"] = group.get("script_hook_type")
        blocks.append(block_dict)
    return blocks


def _fill_gaps_word(blocks: list[dict], words) -> list[dict]:
    """블록 사이 빠진 word를 인접 블록에 할당하여 100% 커버."""
    if not blocks:
        return blocks
    
    # 블록 간 갭 메우기 — 빠진 word를 이전 블록에 할당
    for i in range(len(blocks) - 1):
        curr_indices = blocks[i].get("word_indices", [])
        next_indices = blocks[i + 1].get("word_indices", [])
        if not curr_indices or not next_indices:
            continue
        
        curr_end = max(curr_indices)
        next_start = min(next_indices)
        
        if next_start - curr_end > 1:
            gap = list(range(curr_end + 1, next_start))
            blocks[i]["word_indices"].extend(gap)
            blocks[i]["text"] = " ".join(words[wi].text for wi in sorted(blocks[i]["word_indices"]) if wi < len(words))
            if blocks[i]["word_indices"]:
                blocks[i]["time_range"] = [
                    words[min(blocks[i]["word_indices"])].start,
                    words[max(blocks[i]["word_indices"])].end,
                ]
    
    # 첫 블록 앞의 빠진 word
    if blocks[0].get("word_indices"):
        first_idx = min(blocks[0]["word_indices"])
        if first_idx > 0:
            gap = list(range(0, first_idx))
            blocks[0]["word_indices"] = gap + blocks[0]["word_indices"]
            blocks[0]["text"] = " ".join(words[wi].text for wi in sorted(blocks[0]["word_indices"]) if wi < len(words))
            blocks[0]["time_range"][0] = words[0].start
    
    # 마지막 블록 뒤의 빠진 word
    if blocks[-1].get("word_indices"):
        last_idx = max(blocks[-1]["word_indices"])
        if last_idx < len(words) - 1:
            gap = list(range(last_idx + 1, len(words)))
            blocks[-1]["word_indices"].extend(gap)
            blocks[-1]["text"] = " ".join(words[wi].text for wi in sorted(blocks[-1]["word_indices"]) if wi < len(words))
            blocks[-1]["time_range"][1] = words[-1].end
    
    return blocks


def _validate_groups_word(groups: list[dict], total_words: int) -> bool:
    """Word-level 그룹핑 검증: 연속성, 완전성, 비중복."""
    all_indices = []
    for g in groups:
        indices = g.get("words", [])
        if not indices:
            return False
        for j in range(1, len(indices)):
            if indices[j] != indices[j - 1] + 1:
                return False
        all_indices.extend(indices)
    return sorted(all_indices) == list(range(total_words))


# ── 프롬프트 빌드 ────────────────────────────────────────────────────────────


def _build_prompt(
    stt_output: STTOutput | None,
    output_language: str = "ko",
    hook_end_sec: float | None = None,
) -> tuple[str, bool]:
    """STT를 프롬프트에 삽입. (prompt, is_word_level) 반환."""
    language_rules = LANGUAGE_RULES_TEMPLATE.format(output_language=output_language)

    hook_hint = ""
    if hook_end_sec:
        hook_hint = f"""
## Hook Boundary Hint:
훅 분석 결과, 훅은 약 {hook_end_sec:.1f}초에 끝납니다.
첫 그룹은 이 시점 전후로 잘라주세요.

"""

    if stt_output and stt_output.words:
        full_transcript = _format_words(stt_output)
        prompt = PROMPT_TEMPLATE_WORD.format(
            full_transcript=full_transcript,
            hook_hint=hook_hint,
            language_rules=language_rules,
        )
        return prompt + "\n" + RESPONSE_EXAMPLE_WORD, True

    full_transcript = ""
    if stt_output and stt_output.segments:
        full_transcript = _format_segments(stt_output)
    prompt = PROMPT_TEMPLATE.format(
        full_transcript=full_transcript,
        hook_hint=hook_hint,
        language_rules=language_rules,
    )
    return prompt + "\n" + RESPONSE_EXAMPLE, False


def _extract_usage(response) -> dict:
    """Gemini response에서 usage_metadata 추출."""
    usage = {"input_tokens": 0, "output_tokens": 0, "model": MODEL}
    meta = getattr(response, "usage_metadata", None)
    if meta:
        usage["input_tokens"] = getattr(meta, "prompt_token_count", 0) or 0
        usage["output_tokens"] = getattr(meta, "candidates_token_count", 0) or 0
    return usage


def _normalize_response(data: dict) -> None:
    """Gemini 응답을 정규화 — groups 키 존재 보장."""
    if "groups" not in data:
        data["groups"] = []


async def _call_gemini(
    client,
    prompt: str,
    stt_output: STTOutput | None = None,
    is_word_level: bool = False,
) -> tuple[ScriptOutput, dict]:
    """Gemini API 호출 + 재시도."""

    if is_word_level:
        # word 인덱스 방식 (검증 완화 + 빠진 word 자동 할당)
        _RESPONSE_SCHEMA = {
            "type": "OBJECT",
            "properties": {
                "groups": {
                    "type": "ARRAY",
                    "items": {
                        "type": "OBJECT",
                        "properties": {
                            "words": {
                                "type": "ARRAY",
                                "items": {"type": "INTEGER"},
                            },
                            "block_type": {"type": "STRING"},
                            "alpha": {
                                "type": "OBJECT",
                                "properties": {
                                    "emotion": {"type": "STRING"},
                                    "structure": {"type": "STRING"},
                                    "connection": {"type": "STRING"},
                                },
                            },
                            "summary": {"type": "STRING"},
                            "persuasion_role": {"type": "STRING"},
                            "script_hook_type": {"type": "STRING"},
                        },
                        "required": ["words", "block_type", "summary"],
                    },
                },
            },
            "required": ["groups"],
        }
    else:
        # 기존 segment 인덱스 방식
        _RESPONSE_SCHEMA = {
            "type": "OBJECT",
            "properties": {
                "groups": {
                    "type": "ARRAY",
                    "items": {
                        "type": "OBJECT",
                        "properties": {
                            "segments": {
                                "type": "ARRAY",
                                "items": {"type": "INTEGER"},
                            },
                            "block_type": {"type": "STRING"},
                            "alpha": {
                                "type": "OBJECT",
                                "properties": {
                                    "emotion": {"type": "STRING"},
                                    "structure": {"type": "STRING"},
                                    "connection": {"type": "STRING"},
                                },
                            },
                            "summary": {"type": "STRING"},
                            "persuasion_role": {"type": "STRING"},
                            "script_hook_type": {"type": "STRING"},
                        },
                        "required": ["segments", "block_type", "summary"],
                    },
                },
            },
            "required": ["groups"],
        }

    for attempt in range(MAX_RETRIES):
        try:
            response = await client.aio.models.generate_content(
                model=MODEL,
                contents=[
                    types.Part.from_text(text=prompt),
                ],
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=_RESPONSE_SCHEMA,
                    temperature=0,
                ),
            )
            data = json.loads(response.text)
            _normalize_response(data)

            if is_word_level and stt_output and stt_output.words:
                # word 인덱스 방식 (검증 완화 + 빠진 word 자동 할당)
                groups = data.get("groups", [])
                total_words = len(stt_output.words)
                
                # 커버리지 계산
                all_indices = []
                for g in groups:
                    all_indices.extend(g.get("words", []))
                coverage = len(set(all_indices)) / total_words if total_words > 0 else 0
                
                logger.info("[P10] Gemini 응답 (word-level) | groups=%d, coverage=%.0f%% (%d/%d)", 
                           len(groups), coverage * 100, len(set(all_indices)), total_words)
                
                if groups and coverage >= 0.7:
                    # 70% 이상 커버하면 사용 + 빠진 word 자동 할당
                    blocks = _groups_to_blocks_word(groups, stt_output)
                    blocks = _fill_gaps_word(blocks, stt_output.words)
                    logger.info("[P10] word-level 완료 (gap-fill 후) | blocks=%d", len(blocks))
                elif groups and coverage < 0.7:
                    logger.warning("[P10] 커버리지 %.0f%% 부족 → segment fallback", coverage * 100)
                    blocks = _fallback_single_block(stt_output)
                else:
                    logger.warning("[P10] 빈 응답 → 전체 1블록 폴백")
                    blocks = _fallback_single_block(stt_output)
            elif stt_output and stt_output.segments:
                total_segments = len(stt_output.segments)
                logger.info("[P10] Gemini 응답 (segment-level) | groups=%d, total_segments=%d", len(groups), total_segments)
                if _validate_groups(groups, total_segments):
                    blocks = _groups_to_blocks(groups, stt_output)
                else:
                    logger.warning("[P10] 그룹핑 검증 실패 → 전체 1블록 폴백")
                    blocks = _fallback_single_block(stt_output)
            else:
                blocks = []

            # flow_order + alpha_summary 생성
            flow_order = [b.get("block_type", "") for b in blocks]
            alpha_counts: dict[str, int] = {}
            for b in blocks:
                for key in ("alpha_emotion", "alpha_structure", "alpha_connection"):
                    val = b.get(key)
                    if val:
                        alpha_counts[val] = alpha_counts.get(val, 0) + 1

            first_hook_type = blocks[0].get("script_hook_type") if blocks else None

            result = ScriptOutput(
                blocks=blocks,
                flow_order=flow_order,
                alpha_summary=alpha_counts,
                script_hook_type=first_hook_type,
            )
            return result, _extract_usage(response)
        except Exception as e:
            wait = 2**attempt * 5
            if attempt < MAX_RETRIES - 1:
                logger.warning(
                    "P10 SCRIPT 재시도 %d/%d (%s), %ds 대기...",
                    attempt + 1,
                    MAX_RETRIES,
                    type(e).__name__,
                    wait,
                )
                await asyncio.sleep(wait)
            else:
                raise RuntimeError(
                    f"P10 SCRIPT 실패 ({MAX_RETRIES}회 시도): {e}"
                ) from e
    # unreachable
    raise RuntimeError("P10 SCRIPT 실패")


async def run(
    output_dir: str,
    stt_output: STTOutput | None = None,
    api_key: str | None = None,
    output_language: str = "ko",
    hook_end_sec: float | None = None,
) -> tuple[ScriptOutput, dict]:
    """P10 SCRIPT 실행.

    Args:
        output_dir: 결과 저장 디렉토리
        stt_output: P1 STT 결과
        api_key: Gemini API 키
        output_language: 출력 언어
        hook_end_sec: P_HOOK에서 판단한 훅 경계 시점 (초)

    Returns:
        (ScriptOutput, usage_dict)
    """
    # STT 없거나 segments/words 모두 비어있으면 빈 결과
    if not stt_output or (not stt_output.segments and not stt_output.words):
        logger.warning("[P10] STT 없음 또는 segments/words 0개 → 빈 ScriptOutput 반환")
        return ScriptOutput(blocks=[]), {"input_tokens": 0, "output_tokens": 0, "model": MODEL}

    client = make_client(api_key)

    # 프롬프트 생성 (words 있으면 word-level, 없으면 segment-level)
    prompt, is_word_level = _build_prompt(stt_output, output_language, hook_end_sec=hook_end_sec)

    # Gemini 호출
    result, usage = await _call_gemini(
        client, prompt, stt_output=stt_output, is_word_level=is_word_level
    )

    # 결과 저장
    out_dir = Path(output_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    out_path = out_dir / "p10_script.json"
    out_path.write_text(result.model_dump_json(indent=2), encoding="utf-8")
    logger.info("P10 결과 저장: %s", out_path)

    return result, usage
