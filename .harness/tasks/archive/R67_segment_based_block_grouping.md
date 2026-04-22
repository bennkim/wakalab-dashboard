# R67: STT Segment 기반 블록 그룹핑 — P10 전면 재설계

## 목적
P10의 블록 분류 비결정성을 근본적으로 해결한다.
현재: 텍스트 덩어리를 Gemini에게 "나누기+분류" 동시에 맡김 → 매번 다른 결과.
변경: STT segments(이미 나눠진 문장)를 Gemini에게 "그룹핑+분류"만 맡김 → 경계가 고정되어 일관성 확보.

## 설계

### 3단계 파이프라인

```
Step 1: STT segments 그대로 사용 (P1 결과, 코드, 결정적)
  seg[0] "친정엄마한테 등짝 맞을 뻔했어요."
  seg[1] "빨래 널어둔 거 보시더니..."
  seg[2] "몇 년은 신던 건데..."
  ...

Step 2: Gemini에게 segments 배열 + 인덱스 전달 → 그룹핑+분류 (1회 호출)
  "아래 segments를 설득 블록으로 그룹핑하라. 각 그룹에 segment 인덱스, 블록 타입, 화법을 지정하라."
  → { groups: [ {segments: [0,1,2], block: "benefit", alpha: {...}}, {segments: [3], block: "demo", ...}, ... ] }

Step 3: 코드에서 segment 인덱스로 text + time_range 복원 (결정적)
```

### 핵심 원칙
- Gemini는 "segment 인덱스를 어떻게 묶을지"만 판단 — 텍스트를 자르거나 합치지 않음
- 입력이 같으면 (같은 segments 배열) → 같은 그룹핑 확률 극대화
- time_range = 그룹 내 첫 segment.start ~ 마지막 segment.end (코드로 확정)
- text = 그룹 내 segments의 text를 공백으로 연결 (코드로 확정)

### 모델 선택
- `gemini-2.5-flash` 유지 (Pro는 비용 3배이고, 그룹핑은 Flash로 충분)
- 그룹핑이 불안정하면 그때 Pro로 올림

### 프롬프트 구조 (신규)

```
You are a script structure analyst for shortform marketing videos.

## Video Context
- Product: {product_name} ({product_brand})
- Category: {category} > {sub_category}

## STT Segments (numbered):
[0] 친정엄마한테 등짝 맞을 뻔했어요.
[1] 빨래 널어둔 거 보시더니, 이거 새로 산 거냐고 물어보시는 거예요.
[2] 몇 년은 신던 건데, 전날 빨아서 널어둔 거라 했더니, 어쩜 이렇게 새것처럼 됐냐고 하시더라고요.
[3] 자주 가는 세탁소 사장님한테 물어봤더니, 이거 한두 스푼 물에 섞어서 담가만 두면 찌든 얼룩이 빠진다고 하셔서 해봤거든요.
[4] 그 말 듣자마자 친정엄마 표정이 싹 굳으시더니, 본인은 흰 양말 얼룩 때문에 매번 손으로 빡빡 빨고 있었는데, 왜 이런 게 있다고 말을 안 해줬냐고 하시는 거 있죠.
[5] 바로 하나 주문해 드렸더니, 엄청 좋아하세요.
[6] 흰 양말 얼룩 때문에 손빨래 하시는 분들, 댓글에 나도 남겨주세요.

## Product Claims (reference):
{claims_json}

## Task
Group consecutive segments into persuasion blocks.

Rules:
1. Each group is a list of CONSECUTIVE segment indices (e.g., [0,1,2])
2. Every segment must belong to exactly one group
3. Segments within a group must be consecutive (no gaps)
4. Assign each group a block type and alpha technique
5. Do NOT split a single segment across groups

Block types (10종): pain_point, benefit, differentiation, social_proof, authority, proof, demo, promotion, cta, other
(블록 타입 설명은 기존 프롬프트에서 hook 제거 버전 그대로 사용)

Alpha techniques (화법 21종): (기존 프롬프트 그대로)

## Output (JSON):
{
  "groups": [
    {"segments": [0, 1, 2], "block": "benefit", "alpha": {"emotion": "curiosity", "structure": "story_arc", "connection": null}},
    {"segments": [3], "block": "demo", "alpha": {"emotion": null, "structure": "problem_solution", "connection": "bridge_sentence"}},
    ...
  ],
  "alpha_summary": {"emotion": {...}, "structure": {...}, "connection": {...}}
}
```

### 코드 구조 (p10_script.py 전면 리팩토링)

```python
def _format_segments(stt_output: STTOutput) -> str:
    """STT segments를 번호 매긴 텍스트로 변환."""
    lines = []
    for i, seg in enumerate(stt_output.segments):
        lines.append(f"[{i}] {seg.text}")
    return "\n".join(lines)

def _groups_to_blocks(groups: list[dict], stt_output: STTOutput) -> list[dict]:
    """Gemini 그룹핑 결과 + STT segments → ScriptBlock 목록 변환."""
    blocks = []
    for group in groups:
        seg_indices = group["segments"]
        segs = [stt_output.segments[i] for i in seg_indices]
        block = {
            "block": group["block"],
            "text": " ".join(s.text for s in segs),
            "time_range": [segs[0].start, segs[-1].end],
            "alpha": group.get("alpha", {}),
            "benefit_sub": group.get("benefit_sub"),
            "product_claim_ref": group.get("product_claim_ref"),
            "other_reason": group.get("other_reason"),
        }
        blocks.append(block)
    return blocks
```

### 기존 코드 유지/삭제

| 함수 | 상태 |
|------|------|
| `_format_transcript()` | 삭제 → `_format_segments()` 대체 |
| `_build_prompt()` | 수정 — segments 번호 형식 사용 |
| `_normalize_response()` | 대폭 수정 — groups 기반 처리 |
| `merge_consecutive_blocks()` | 삭제 (Gemini가 이미 그룹으로 묶음) |
| `merge_short_blocks()` | 삭제 (segment 기반이라 불필요) |
| `_reclassify_other()` | 유지 (other 그룹 재분류) |
| `_assign_time_ranges()` | 삭제 → `_groups_to_blocks()`에 통합 |
| `_call_gemini()` | 수정 — stt_output 받아서 groups→blocks 변환 |

### Validation
- 모든 segment가 정확히 1개 그룹에 속하는지 확인
- segment 인덱스가 연속인지 확인
- 빈 그룹 없는지 확인
- 실패 시 폴백: 전체를 1개 benefit 블록으로

## 산출물

### 1. `core/pipeline/p10_prompts.py` — 프롬프트 전면 교체
- PROMPT_TEMPLATE: segment 번호 기반 입력 + groups 출력
- RESPONSE_EXAMPLE: groups 형식
- 블록 타입/화법 설명은 기존 유지 (hook 제외)

### 2. `core/pipeline/p10_script.py` — 전면 리팩토링
- `_format_segments()` 신규
- `_groups_to_blocks()` 신규
- `_validate_groups()` 신규 (검증)
- `_build_prompt()` 수정
- `_normalize_response()` 수정 (groups 기반)
- `_call_gemini()` 수정
- `run()` 수정
- 삭제: `_format_transcript`, `merge_consecutive_blocks`, `merge_short_blocks`, `_assign_time_ranges`

### 3. `core/schemas/pipeline.py` — ScriptOutput 스키마 변경 없음
- ScriptBlock은 그대로 유지 (block, text, time_range, alpha 등)
- Gemini 응답은 groups 형식이지만, 코드에서 ScriptBlock으로 변환

## 수용 기준 (Acceptance Criteria)

### 자동 검증 가능
- [ ] `python -m py_compile core/pipeline/p10_script.py` 통과
- [ ] `python -m py_compile core/pipeline/p10_prompts.py` 통과
- [ ] `grep "_format_segments" core/pipeline/p10_script.py` — 함수 존재
- [ ] `grep "_groups_to_blocks" core/pipeline/p10_script.py` — 함수 존재
- [ ] `grep "_validate_groups" core/pipeline/p10_script.py` — 함수 존재
- [ ] `grep "merge_consecutive_blocks\|merge_short_blocks\|_assign_time_ranges\|_format_transcript" core/pipeline/p10_script.py` — 0건 (삭제 확인)

### AI 리뷰 검증
- [ ] 프롬프트에 segment 인덱스 기반 입출력 사용
- [ ] Gemini 응답의 groups → ScriptBlock 변환이 정확 (text, time_range, alpha)
- [ ] 모든 segment가 정확히 1개 그룹에 속하는지 validation 존재
- [ ] STT가 None이거나 segments가 비어있을 때 크래시 없음
- [ ] ScriptOutput 스키마 하위 호환 (P12, P13에 영향 없음)

### 파괴 테스트
- [ ] STT segments 0개 → 빈 ScriptOutput 반환
- [ ] STT segments 1개 → 1블록 정상
- [ ] Gemini가 비연속 인덱스 반환 시 validation 실패 → 폴백
- [ ] Gemini가 segment 누락 시 validation 실패 → 폴백

## 파일 목록

| 파일 | 신규/수정 | 설명 |
|------|----------|------|
| `core/pipeline/p10_prompts.py` | 전면 수정 | segment 기반 프롬프트 |
| `core/pipeline/p10_script.py` | 전면 리팩토링 | groups 기반 파이프라인 |

## 비고
- orchestrator.py 변경 없음 (P10 인터페이스 동일)
- P12, P13 변경 없음 (ScriptOutput 스키마 동일)
- 프론트엔드 변경 없음 (recipe_json의 script.blocks 구조 동일)
- 비용: Flash 유지, 토큰 약간 증가 (segment 번호 추가) → 건당 +$0.001 미만
