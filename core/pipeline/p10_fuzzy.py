"""P10 퍼지 매칭 유틸리티 — start_text/end_text → word timestamp 매핑.

ai-api의 SttOnlyChunkerLite 방식을 와카랩에 적용.
LLM이 인덱스가 아닌 텍스트 경계를 반환 → 코드가 타임스탬프 복원.
"""

from __future__ import annotations

import logging
from rapidfuzz import fuzz

from core.schemas.pipeline import STTWord

logger = logging.getLogger(__name__)

# 매칭 설정
MIN_MATCH_SCORE = 55  # partial_ratio 최소 점수
WINDOW_SIZES = [3, 5, 7, 2, 1]  # word 슬라이딩 윈도우 크기 (우선순위)


def _normalize_text(text: str) -> str:
    """비교를 위한 텍스트 정규화."""
    import re
    text = re.sub(r'[.,!?;:\'"()\[\]{}]', '', text)
    return text.strip().lower()


def find_timestamp_for_text(
    target_text: str,
    words: list[STTWord],
    search_start_idx: int = 0,
    use_start: bool = True,
) -> tuple[float | None, int | None]:
    """target_text와 가장 가까운 word timestamp를 퍼지 매칭으로 찾기.
    
    Args:
        target_text: LLM이 반환한 경계 텍스트
        words: STTWord 리스트
        search_start_idx: 검색 시작 인덱스 (순차 제약)
        use_start: True면 시작 시간, False면 종료 시간 반환
    
    Returns:
        (timestamp, word_index) 또는 (None, None)
    """
    if not target_text or not words:
        return None, None
    
    target_clean = _normalize_text(target_text)
    if not target_clean:
        return None, None
    
    best_score = 0
    best_idx = None
    
    # 여러 윈도우 크기로 시도
    for window_size in WINDOW_SIZES:
        for i in range(search_start_idx, max(len(words) - window_size + 1, search_start_idx + 1)):
            end_i = min(i + window_size, len(words))
            window_words = words[i:end_i]
            window_text = _normalize_text(" ".join(w.text for w in window_words))
            
            if not window_text:
                continue
            
            score = fuzz.partial_ratio(target_clean, window_text)
            
            if score > best_score:
                best_score = score
                best_idx = i
                
                # 완벽 매칭이면 바로 반환
                if score >= 95:
                    break
        
        if best_score >= 95:
            break
    
    if best_score < MIN_MATCH_SCORE or best_idx is None:
        logger.warning(
            "[P10-fuzzy] 매칭 실패: target='%s', best_score=%d, search_start=%d",
            target_text[:30], best_score, search_start_idx,
        )
        return None, None
    
    word = words[best_idx]
    timestamp = word.start if use_start else word.end
    
    logger.debug(
        "[P10-fuzzy] 매칭: '%s' → [%d] '%s' (score=%d, t=%.2f)",
        target_text[:30], best_idx, word.text, best_score, timestamp,
    )
    
    return timestamp, best_idx


def map_groups_to_blocks(
    groups: list[dict],
    words: list[STTWord],
) -> list[dict]:
    """LLM 그룹 (start_text/end_text) → 블록 (time_range + word_indices).
    
    순차적으로 매핑하여 이전 블록의 끝 이후부터 검색.
    """
    blocks = []
    search_start = 0
    
    for i, group in enumerate(groups):
        start_text = group.get("start_text", "")
        end_text = group.get("end_text", "")
        
        # start: 이전 블록 끝 바로 다음에서 시작 (갭 방지)
        start_idx = search_start
        start_time = words[start_idx].start if start_idx < len(words) else 0.0
        
        # start_text로 매칭 시도 (보정용)
        matched_time, matched_idx = find_timestamp_for_text(
            start_text, words, search_start_idx=search_start, use_start=True,
        )
        # 매칭된 위치가 search_start와 2 이내면 사용
        if matched_idx is not None and abs(matched_idx - search_start) <= 2:
            start_idx = matched_idx
            start_time = matched_time
        
        # end 매칭
        end_time, end_idx = find_timestamp_for_text(
            end_text, words, search_start_idx=start_idx, use_start=False,
        )
        
        if end_time is None or end_idx is None:
            # end 매칭 실패 → 다음 블록 start 직전까지
            if i + 1 < len(groups):
                next_start_text = groups[i + 1].get("start_text", "")
                _, next_idx = find_timestamp_for_text(
                    next_start_text, words, search_start_idx=start_idx + 1, use_start=True,
                )
                if next_idx is not None and next_idx > start_idx:
                    end_idx = next_idx - 1
                else:
                    end_idx = min(start_idx + 10, len(words) - 1)
            else:
                # 마지막 블록 → 끝까지
                end_idx = len(words) - 1
            end_time = words[end_idx].end
        
        # word_indices 생성
        word_indices = list(range(start_idx, end_idx + 1))
        text = " ".join(words[wi].text for wi in word_indices if wi < len(words))
        
        alpha = group.get("alpha") or {}
        block = {
            "text": text,
            "time_range": [start_time, end_time],
            "summary": group.get("summary", ""),
            "persuasion_role": group.get("persuasion_role", ""),
            "technique": "",
            "segment_indices": [],
            "word_indices": word_indices,
            "block_type": group.get("block_type", ""),
            "alpha_emotion": alpha.get("emotion"),
            "alpha_structure": alpha.get("structure"),
            "alpha_connection": alpha.get("connection"),
        }
        
        if len(blocks) == 0:
            block["script_hook_type"] = group.get("script_hook_type")
        
        blocks.append(block)
        search_start = end_idx + 1
    
    # 갭 메우기: 블록 사이 빠진 word를 이전 블록에 할당
    for i in range(len(blocks) - 1):
        curr_end = blocks[i]["word_indices"][-1] if blocks[i]["word_indices"] else -1
        next_start = blocks[i + 1]["word_indices"][0] if blocks[i + 1]["word_indices"] else curr_end + 1
        gap = next_start - curr_end - 1
        if gap > 0:
            # 갭의 word를 현재 블록에 추가
            gap_indices = list(range(curr_end + 1, next_start))
            blocks[i]["word_indices"].extend(gap_indices)
            blocks[i]["text"] = " ".join(
                words[wi].text for wi in blocks[i]["word_indices"] if wi < len(words)
            )
            blocks[i]["time_range"][1] = words[blocks[i]["word_indices"][-1]].end
    
    # 마지막 블록이 전체를 커버하지 못하면 확장
    if blocks and blocks[-1]["word_indices"]:
        last_covered = blocks[-1]["word_indices"][-1]
        if last_covered < len(words) - 1:
            blocks[-1]["word_indices"].extend(range(last_covered + 1, len(words)))
            blocks[-1]["text"] = " ".join(
                words[wi].text for wi in blocks[-1]["word_indices"] if wi < len(words)
            )
            blocks[-1]["time_range"][1] = words[-1].end
    
    return blocks
