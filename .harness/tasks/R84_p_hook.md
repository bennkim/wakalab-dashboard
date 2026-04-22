# R84: P_HOOK 신규 Phase — 훅 판단

## 목적
훅 경계(hook_end_sec)와 훅 유형을 LLM이 판단하는 독립 Phase.
P10에 hook_end_sec를 전달하여 블록 분리 정확도 향상.

## 설계 문서
`docs/PIPELINE_V3_FINAL.md`, `docs/HOOK_ANALYSIS_DESIGN.md` 참조

---

## Task 1: HookJudgment 스키마 (`core/schemas/pipeline.py`)

```python
class HookJudgment(BaseModel):
    hook_end_sec: float = Field(description="훅 구간 종료 시점 (초)")
    script_hook_type: str | None = Field(default=None, description="대본 훅 유형 (9종)")
    visual_hook_type: str = Field(default="static_talk", description="영상 훅 유형 (8종)")
    hook_summary: str = Field(default="", description="훅 작동 방식 분석 (2~3문장)")
    hook_promise: str = Field(default="", description="훅이 시청자에게 한 약속 (1문장)")
    weakness: str | None = Field(default=None, description="훅의 약한 부분")
```

---

## Task 2: P_HOOK 구현 (`core/pipeline/p_hook.py` — 신규)

### 입력 데이터 조합
```python
def _build_hook_input(
    p1_output: STTOutput | None,
    p3_output: ExtractOutput | None,
    p4_output: ClassifyOutput | None,
) -> dict:
    """첫 10초 데이터만 추출."""
    
    # STT 첫 10초
    stt_first_10 = []
    if p1_output and p1_output.words:
        stt_first_10 = [w for w in p1_output.words if w.start <= 10.0]
    elif p1_output and p1_output.segments:
        stt_first_10 = [s for s in p1_output.segments if s.start <= 10.0]
    
    # P3 에너지 첫 10초
    energy_first_10 = []
    if p3_output and p3_output.frames:
        energy_first_10 = [
            {"t": f.timestamp, "edge_diff": round(f.edge_diff, 1), "color_diff": round(f.color_diff, 2)}
            for f in p3_output.frames if f.timestamp <= 10.0
        ]
    
    # P4 프레임 첫 10초
    frames_first_10 = []
    if p4_output and p4_output.frames:
        frames_first_10 = [
            {"t": f.timestamp, "shot_type": f.shot_type, "has_product": f.has_product,
             "has_person": f.has_person, "description": f.description,
             "text_content": f.text_content, "text_position": f.text_position}
            for f in p4_output.frames if f.timestamp <= 10.0
        ]
    
    return {
        "stt": stt_first_10,
        "energy": energy_first_10,
        "frames": frames_first_10,
    }
```

### 프롬프트
```python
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
   - 보통 2~5초, 최대 8초
   
2. script_hook_type: 대본 훅 유형 (나레이션 없으면 null)
   - pain_trigger / belief_break / specific_number / provocative / curiosity_gap
   - authority_intro / target_callout / story_open / result_first

3. visual_hook_type: 영상 훅 유형
   - face_closeup / text_first / product_reveal / action_start
   - before_after / scene_change / static_talk / pattern_break

4. hook_summary: 이 훅이 어떻게 작동하는가 (대본 × 영상 × 에너지 교차 분석, 2~3문장)

5. hook_promise: 훅이 시청자에게 한 약속 (1문장)

6. weakness: 훅의 약한 부분 (없으면 null)

JSON으로 응답:"""
```

### run() 함수
```python
MODEL = "gemini-2.5-flash"
MAX_RETRIES = 3

async def run(
    p1_output: STTOutput | None,
    p3_output: ExtractOutput | None,
    p4_output: ClassifyOutput | None,
    product_name: str = "unknown",
    category: str = "other",
    api_key: str | None = None,
) -> tuple[HookJudgment, dict]:
    """P_HOOK 실행 — 훅 판단."""
    hook_input = _build_hook_input(p1_output, p3_output, p4_output)
    
    prompt = PROMPT.format(
        stt=json.dumps(hook_input["stt"], ensure_ascii=False, default=str),
        frames=json.dumps(hook_input["frames"], ensure_ascii=False),
        energy=json.dumps(hook_input["energy"], ensure_ascii=False),
        product=product_name,
        category=category,
    )
    
    client = make_client(api_key)
    # ... Gemini 호출 + 재시도 + 파싱 ...
    
    return HookJudgment(**parsed), usage
```

### fallback (Gemini 실패 시)
```python
def _fallback_hook(p1_output, p3_output) -> HookJudgment:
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
```

---

## Task 3: orchestrator 수정 (`core/orchestrator.py`)

### 병렬② 추가: P4 + P_HOOK 동시 실행

기존:
```python
# P10은 P1 후
p10_result = await _run_phase("P10_SCRIPT", ...)
```

변경:
```python
from core.pipeline import p_hook

# ── 병렬②: P4 + P_HOOK ──
p4_result, p_hook_result = await asyncio.gather(
    _run_phase("P4_CLASSIFY", p04_classify.run(...), ...),
    _run_phase("P_HOOK", p_hook.run(
        p1_output=p1_result,
        p3_output=p3_result,
        p4_output=None,  # P4 아직 안 끝남 → P3만으로
        product_name=p2_result.product.name if p2_result else "unknown",
        category=p2_result.product.category if p2_result else "other",
        api_key=config.gemini_api_key,
    ), ...),
)

# ── P10: P_HOOK.hook_end_sec 전달 ──
p10_result = await _run_phase("P10_SCRIPT", p10_script.run(
    output_dir,
    stt_output=p1_result,
    api_key=config.gemini_api_key,
    output_language=config.output_language,
    hook_end_sec=p_hook_result.hook_end_sec if p_hook_result else None,
), ...)
```

### PHASE_MAPPING에 P_HOOK 추가
```python
"P_HOOK": lambda video_path, output_dir, config, input_data: p_hook.run(...)
```

---

## Task 4: P10에 hook_end_sec 힌트 전달 (`core/pipeline/p10_script.py`)

### run() 함수에 hook_end_sec 파라미터 추가

```python
async def run(output_dir, stt_output, api_key=None, output_language="ko", hook_end_sec=None):
```

### 프롬프트에 힌트 추가 (hook_end_sec가 있을 때)

```python
hook_hint = ""
if hook_end_sec:
    hook_hint = f"""
## Hook Boundary Hint:
훅 분석 결과, 훅은 약 {hook_end_sec:.1f}초에 끝납니다.
첫 그룹은 이 시점 전후로 잘라주세요.
"""

prompt = template.format(
    full_transcript=formatted,
    hook_hint=hook_hint,
    language_rules=language_rules,
)
```

---

## 수정 금지 파일
- `core/pipeline/p01_stt.py`
- `core/pipeline/p02_scan.py`
- `core/pipeline/p03_extract.py`
- `core/pipeline/p04_classify.py`
- `core/pipeline/p07_product.py`
- `core/pipeline/p12_build.py`
- `core/pipeline/p13_evaluate.py`
- `frontend/`
- `backend/app/`

## 수용 기준
- [ ] `core/pipeline/p_hook.py` 파일 생성
- [ ] HookJudgment 스키마 정의
- [ ] P_HOOK이 첫 10초 데이터로 훅 판단
- [ ] Gemini 실패 시 fallback 작동
- [ ] orchestrator에서 P4 + P_HOOK 병렬 실행
- [ ] P10에 hook_end_sec 힌트 전달
- [ ] 전체 Python 컴파일 통과
- [ ] git commit (배포 안 함)

## 예상 공수: 1.5~2시간
