# R83: P1 word 보존 + P10 word-level 전환 + technique 삭제

## 목적
P10을 segment 기반 → word-level 기반으로 전환한다.
P1에서 word-level timestamp을 보존하고, P10이 word 인덱스로 그루핑한다.
P_HOOK.hook_end_sec 연동은 R84에서 — 이번에는 word-level 전환만.

## 설계 문서
`docs/PIPELINE_V3_FINAL.md` 참조

---

## Task 1: P1 STTOutput에 words 보존 (`core/schemas/pipeline.py`)

### STTWord 모델 추가
```python
class STTWord(BaseModel):
    text: str
    start: float  # 초
    end: float    # 초
```

### STTOutput에 words 필드 추가
```python
class STTOutput(BaseModel):
    segments: list[STTSegment]
    words: list[STTWord] = Field(default_factory=list)  # 신규
    narration_type: NarrationType
    language: str
    full_text: str
    total_speech_sec: float
```

### 수용 기준
- [ ] `python -c "from core.schemas.pipeline import STTWord, STTOutput"` 통과

---

## Task 2: P1 STT에서 words 저장 (`core/pipeline/p01_stt.py`)

### `_group_tokens_into_sentences()` 수정
현재 `_words` 리스트를 임시로 만들었다 버리는데, STTOutput.words에 보존.

### run() 함수에서 words 전달
```python
# _group_tokens_into_sentences 반환값에서 words도 받기
# 또는 별도로 words 리스트 구성

# Soniox tokens → STTWord 변환
words = []
for t in tokens:
    txt = t["text"].lstrip()
    if txt:
        words.append(STTWord(
            text=txt,
            start=t["start_ms"] / 1000,
            end=t["end_ms"] / 1000,
        ))

stt_output = STTOutput(
    segments=segments,
    words=words,  # 추가
    ...
)
```

주의: Soniox tokens에서 공백 시작하는 토큰은 이전 토큰과 합쳐지는 로직이 있음 (`_group_tokens_into_sentences`의 word 결합 로직 참조). 같은 방식으로 STTWord도 결합해야 함.

### 수용 기준
- [ ] STTOutput.words에 word-level timestamp이 채워짐
- [ ] 기존 segments 생성에 영향 없음

---

## Task 3: P10 word-level 프롬프트 전환 (`core/pipeline/p10_prompts.py` + `p10_script.py`)

### `_format_segments()` → `_format_words()` 변경 (p10_script.py)

```python
def _format_words(stt_output: STTOutput) -> str:
    """STT words를 번호 + 시간 + 텍스트로 변환."""
    return "\n".join(
        f"[{i}] ({w.start:.1f}~{w.end:.1f}s) {w.text}"
        for i, w in enumerate(stt_output.words)
    )
```

words가 비어있으면 기존 segment 기반으로 fallback:
```python
def _format_input(stt_output: STTOutput) -> tuple[str, bool]:
    """words 있으면 word-level, 없으면 segment-level. (formatted_text, is_word_level) 반환."""
    if stt_output.words:
        return _format_words(stt_output), True
    return _format_segments(stt_output), False
```

### PROMPT_TEMPLATE 변경 (p10_prompts.py)

`## Numbered STT Segments` → 조건부 헤더:
```python
PROMPT_TEMPLATE_WORD = """You are a script structure analyst for shortform marketing videos.

## Word-level STT (each line = one word with timestamp):
{full_transcript}

## Task: Group consecutive words into meaningful persuasion blocks.

For each group, provide:
- words: list of consecutive word indices (e.g., [0, 1, 2, 3, 4])
- block_type: one of the 9 types below (English enum value)
- alpha: object with emotion/structure/connection (English enum value or null)
- summary: 이 그룹이 전달하는 핵심 메시지 요약 (한국어)
- persuasion_role: 이 그룹의 설득 역할 (한국어)

For the FIRST group only, also provide:
- script_hook_type: one of the 9 hook types below (English enum value)

(나머지 Block Type, Hook Type, Alpha 정의는 기존과 동일)

## Grouping Rules (엄격 준수):
1. 연속 인덱스만 허용
2. 모든 word가 정확히 1개 그룹에 속해야 함 — 누락/중복 금지
3. block_type은 9종 중 하나를 반드시 선택
4. summary, persuasion_role은 반드시 한국어로 작성

## Time-Aware Grouping Rules:
5. 첫 그룹(훅)은 3초 전후로 짧게 — 훅 문장과 후속 설명은 분리
6. 한 그룹의 총 시간이 8초를 넘으면 의미 전환점에서 분리 재검토
7. word의 시간 정보를 참고하여 그루핑 판단에 활용

{language_rules}

Response (JSON only):"""
```

### technique 필드 삭제
- PROMPT_TEMPLATE에서 `technique` 관련 줄 제거
- RESPONSE_EXAMPLE에서 `technique` 제거

### `_groups_to_blocks()` 수정 (p10_script.py)

word 인덱스 기반 → time_range 복원:
```python
def _groups_to_blocks_word(groups: list[dict], stt_output: STTOutput) -> list[dict]:
    """Word-level 그룹핑 결과 → ScriptBlock 목록 변환."""
    blocks = []
    for group in groups:
        word_indices = group.get("words", [])
        if not word_indices:
            continue
        words = [stt_output.words[i] for i in word_indices]
        alpha = group.get("alpha") or {}
        block_dict = {
            "text": " ".join(w.text for w in words),
            "time_range": [words[0].start, words[-1].end],
            "summary": group.get("summary", ""),
            "persuasion_role": group.get("persuasion_role", ""),
            "technique": "",  # 삭제됨 — 빈 문자열 (하위 호환)
            "segment_indices": [],  # word-level에서는 사용 안 함
            "word_indices": word_indices,  # 신규
            "block_type": group.get("block_type", ""),
            "alpha_emotion": alpha.get("emotion"),
            "alpha_structure": alpha.get("structure"),
            "alpha_connection": alpha.get("connection"),
        }
        if len(blocks) == 0:
            block_dict["script_hook_type"] = group.get("script_hook_type")
        blocks.append(block_dict)
    return blocks
```

### `_validate_groups()` 수정

word-level 검증:
```python
def _validate_groups_word(groups: list[dict], total_words: int) -> bool:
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
```

### run() 함수 분기

```python
async def run(output_dir, stt_output, api_key=None, output_language="ko"):
    formatted, is_word_level = _format_input(stt_output)
    
    if is_word_level:
        prompt = PROMPT_TEMPLATE_WORD.format(...)
        # ... Gemini 호출 ...
        # 검증
        if _validate_groups_word(groups, len(stt_output.words)):
            blocks = _groups_to_blocks_word(groups, stt_output)
        else:
            blocks = _fallback_single_block(stt_output)
    else:
        # 기존 segment 기반 (fallback)
        prompt = PROMPT_TEMPLATE.format(...)
        # ... 기존 로직 ...
```

### 수용 기준
- [ ] words 있으면 word-level 프롬프트 사용
- [ ] words 없으면 기존 segment 프롬프트 사용 (fallback)
- [ ] technique 필드 프롬프트에서 제거
- [ ] word_indices로 time_range 복원 정확
- [ ] `python -m py_compile core/pipeline/p10_script.py` 통과
- [ ] `python -m py_compile core/pipeline/p10_prompts.py` 통과

---

## Task 4: ScriptBlock 스키마 변경 (`core/schemas/pipeline.py`)

```python
class ScriptBlock(BaseModel):
    text: str
    time_range: list[float]
    summary: str = ""
    persuasion_role: str = ""
    technique: str = ""  # deprecated — 빈 문자열 유지 (하위 호환)
    segment_indices: list[int] = Field(default_factory=list)
    word_indices: list[int] = Field(default_factory=list)  # 신규
    block_type: str = ""
    alpha_emotion: str | None = None
    alpha_structure: str | None = None
    alpha_connection: str | None = None
    script_hook_type: str | None = None
```

### 수용 기준
- [ ] word_indices 필드 추가됨
- [ ] technique은 빈 문자열 (삭제 아닌 deprecated)
- [ ] 기존 코드에서 technique 참조 시 에러 없음

---

## 수정 금지 파일
- `core/pipeline/p02_scan.py`
- `core/pipeline/p03_extract.py`
- `core/pipeline/p04_classify.py`
- `core/pipeline/p07_product.py`
- `core/pipeline/p12_build.py`
- `core/pipeline/p13_evaluate.py`
- `core/orchestrator.py`
- `frontend/`
- `backend/app/`

## 전체 수용 기준
- [ ] STTOutput.words에 word-level timestamp 보존
- [ ] P10이 word-level로 그루핑 (words 있을 때)
- [ ] P10이 segment-level로 fallback (words 없을 때)
- [ ] technique 프롬프트에서 제거, 스키마에서 deprecated
- [ ] 전체 Python 컴파일 통과
- [ ] git commit (배포 안 함)

## 예상 공수
- Task 1 (스키마): 10분
- Task 2 (P1 words): 20분
- Task 3 (P10 전환): 40분
- Task 4 (ScriptBlock): 10분
- **총: 1~1.5시간**
