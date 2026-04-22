# R65: P10 시맨틱 블록 분류 — 타임스탬프 제거 + 사후 매핑

## 목적
같은 대본의 영상이라도 STT 타이밍 차이로 블록 분류가 달라지는 문제를 해결한다.
P10에서 타임스탬프를 제거하고 텍스트 의미만으로 블록을 분류한 뒤, 사후에 STT segments와 매칭하여 time_range를 복원한다.

## 현재 문제
```
01_콘농: flow = hook→benefit→demo→pain_point→cta          (5블록)
02_콘농: flow = hook→benefit→demo→pain_point→social_proof→cta (6블록)
```
같은 대본인데 "바로 하나 주문해 드렸더니, 엄청 좋아하세요"가:
- 01에서는 cta에 합쳐짐
- 02에서는 social_proof로 분리됨
원인: STT 타이밍 차이 → Gemini가 타이밍 보고 블록 경계를 다르게 판단

## 설계

### Step 1: P10 프롬프트에서 타임스탬프 제거 (Gemini 입력)

변경 전:
```
[0.3-5.2] 친정엄마한테 등짝 맞을 뻔했어요.
[5.2-9.8] 몇 년은 신던 건데...
```

변경 후:
```
친정엄마한테 등짝 맞을 뻔했어요. 빨래 널어둔 거 보시더니, 이거 새로 산 거냐고 물어보시는 거예요. 몇 년은 신던 건데, 전날 빨아서 널어둔 거라 했더니, 어쩜 이렇게 새것처럼 됐냐고 하시더라고요. ...
```

### Step 2: Gemini 응답에서 time_range 대신 텍스트 경계로 블록 반환

변경 전 (Gemini 응답):
```json
{"block": "hook", "text": "친정엄마한테...", "time_range": [0.3, 5.2]}
```

변경 후 (Gemini 응답):
```json
{"block": "hook", "text": "친정엄마한테 등짝 맞을 뻔했어요. 빨래 널어둔 거 보시더니, 이거 새로 산 거냐고 물어보시는 거예요."}
```
→ time_range는 Gemini가 생성하지 않음

### Step 3: 코드에서 STT segments와 텍스트 매칭하여 time_range 복원

```python
def _assign_time_ranges(blocks: list[dict], stt_segments: list) -> list[dict]:
    """블록 텍스트와 STT segments를 매칭하여 time_range 부여.
    
    알고리즘:
    1. 전체 STT를 하나의 문자열로 합침 (각 segment 위치 기록)
    2. 각 블록의 text가 전체 문자열에서 어디에 위치하는지 찾기
    3. 해당 위치에 걸치는 segments의 start/end로 time_range 설정
    """
```

## 산출물

### 1. `core/pipeline/p10_script.py` 수정

#### `_format_transcript()` 변경
```python
def _format_transcript(stt_output: STTOutput) -> str:
    """P1 STT segments를 타임스탬프 없이 텍스트만 반환."""
    return " ".join(seg.text for seg in stt_output.segments)
```

#### `_assign_time_ranges()` 신규 함수
```python
def _assign_time_ranges(blocks: list[dict], stt_output: STTOutput) -> None:
    """블록 텍스트를 STT segments와 매칭하여 time_range 부여."""
    if not stt_output or not stt_output.segments:
        # STT 없으면 균등 분배
        return
    
    segments = stt_output.segments
    seg_idx = 0  # 현재 매칭 중인 segment 인덱스
    
    for block in blocks:
        block_text = block.get("text", "").strip()
        if not block_text:
            block["time_range"] = [0, 0]
            continue
        
        # 블록 텍스트의 시작/끝에 매칭되는 segment 찾기
        start_seg = None
        end_seg = None
        
        # 순차 매칭: 블록 텍스트의 첫 N글자가 segment에 포함되는지
        for i in range(seg_idx, len(segments)):
            seg_text = segments[i].text.strip()
            if start_seg is None and seg_text and block_text[:20] in seg_text or seg_text in block_text[:len(seg_text)+10]:
                start_seg = i
            if start_seg is not None:
                # 블록 텍스트의 마지막 부분이 이 segment에 포함되면 종료
                if seg_text and (block_text[-20:] in seg_text or seg_text in block_text[-(len(seg_text)+10):]):
                    end_seg = i
                    seg_idx = i + 1
                    break
        
        if start_seg is not None and end_seg is not None:
            block["time_range"] = [segments[start_seg].start, segments[end_seg].end]
        elif start_seg is not None:
            block["time_range"] = [segments[start_seg].start, segments[min(start_seg+1, len(segments)-1)].end]
        else:
            block["time_range"] = [0, 0]
```

주의: 위 알고리즘은 가이드일 뿐, 실제 구현에서는 더 견고한 부분 문자열 매칭 필요.
핵심 원칙: segments를 순차적으로 소비하면서 블록에 배정 (블록 순서 = 시간 순서).

#### `_normalize_response()` 수정
time_range 관련 병합 로직에서 time_range가 없을 때의 처리 추가.

#### `_call_gemini()` 후 `_assign_time_ranges()` 호출
```python
result, usage = await _call_gemini(client, prompt)
# 시맨틱 블록에 time_range 사후 매핑
if stt_output:
    _assign_time_ranges_to_output(result, stt_output)
```

### 2. `core/pipeline/p10_prompts.py` 수정

프롬프트 템플릿에서:
- `{full_transcript_with_timestamps}` → `{full_transcript}` 변수명 변경
- 프롬프트 지시에 "time_range를 출력하지 마라" 추가
- Response example에서 time_range 제거

### 3. `core/schemas/pipeline.py` 수정

ScriptBlock의 time_range를 optional로 변경 (Gemini 응답에 없으므로):
```python
class ScriptBlock(BaseModel):
    block: BlockType
    text: str
    time_range: list[float] = Field(default_factory=lambda: [0, 0])  # 사후 매핑
    ...
```

## 수용 기준 (Acceptance Criteria)

### 자동 검증 가능 (check-acceptance.sh)
- [ ] `python -m py_compile core/pipeline/p10_script.py` 통과
- [ ] `python -m py_compile core/pipeline/p10_prompts.py` 통과
- [ ] `grep -c "start.*end\|\\[.*-.*\\]" core/pipeline/p10_prompts.py` 에서 STT 타임스탬프 포맷 0건 (프롬프트에서 제거됨)
- [ ] `grep "time_range" core/pipeline/p10_prompts.py` — PROMPT_TEMPLATE 내에 time_range 출력 지시 없음
- [ ] `grep "_assign_time_ranges" core/pipeline/p10_script.py` — 함수 존재

### AI 리뷰 검증 (ai-review.sh)
- [ ] P10 프롬프트에 타임스탬프가 포함되지 않음
- [ ] time_range 사후 매핑이 STT segments 순서를 보장
- [ ] STT가 None일 때 크래시 없음 (폴백: 균등 분배 또는 [0,0])
- [ ] 기존 normalize_response의 병합 로직이 time_range 없이도 동작
- [ ] ScriptOutput 스키마 하위 호환 유지 (time_range 필드 존재)

### 파괴 테스트 (ai-break.sh)
- [ ] STT segments 0개인 영상 (무음) → 크래시 없음
- [ ] 블록 텍스트와 STT 텍스트가 미세하게 다를 때 (Gemini가 약간 변형) → 매칭 실패 시 폴백
- [ ] 1개 블록만 있는 영상 → 전체 time_range 정상

## 파일 목록

| 파일 | 신규/수정 | 설명 |
|------|----------|------|
| `core/pipeline/p10_script.py` | 수정 | _format_transcript 변경, _assign_time_ranges 추가, run 수정 |
| `core/pipeline/p10_prompts.py` | 수정 | 타임스탬프 제거, time_range 출력 제거 |
| `core/schemas/pipeline.py` | 수정 | ScriptBlock.time_range default 추가 |

## 비고
- P12(BUILD)는 변경 불필요 — P10 출력의 time_range가 채워진 상태로 전달됨
- 텍스트 매칭 알고리즘: 정확한 substring match보다 fuzzy matching이 안전 (Gemini가 텍스트를 약간 변형할 수 있음). 단, 첫 버전은 순차 segment 소비로 충분.
- 이 변경으로 "같은 대본 → 같은 블록 분류" 100% 보장됨
