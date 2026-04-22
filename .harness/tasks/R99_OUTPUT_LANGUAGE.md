# R99: 전 파이프라인 output_language 통일

> 작성: 브릿지
> 규칙: 모든 Phase가 output_language를 받아서 해당 언어로 출력

---

## 목적

P04, P_HOOK, P_SCENE에 output_language 파라미터를 추가하여 전 파이프라인 다국어 통일.

---

## 변경 파일 (4개)

| 파일 | 변경 |
|------|------|
| `core/pipeline/p04_classify.py` | run()에 output_language 추가, PROMPT에 언어 지시 |
| `core/pipeline/p_hook.py` | run()에 output_language 추가, PROMPT에 언어 지시 |
| `core/pipeline/p_scene.py` | run()에 output_language 추가, PROMPT에 언어 지시 |
| `core/orchestrator.py` | P4_CLASSIFY, P_HOOK, P_SCENE 호출에 output_language 전달 |

---

## 1. P04 — `core/pipeline/p04_classify.py`

### run() 시그니처
```python
# 변경 전
async def run(frames_dir: str, timestamps: list[float], api_key: str | None = None) -> tuple[ClassifyOutput, dict]:

# 변경 후
async def run(frames_dir: str, timestamps: list[float], api_key: str | None = None, output_language: str = "ko") -> tuple[ClassifyOutput, dict]:
```

### PROMPT 변경
description 줄만 변경:
```
- description: What is shown in this frame? (1 sentence, in {output_language})
```
PROMPT를 `PROMPT_TEMPLATE`로 이름 변경하고, run() 안에서 `PROMPT_TEMPLATE.format(output_language=output_language)` 하거나,
또는 PROMPT 맨 끝에 `\nAll text output (description) must be in {output_language}.` 추가.

_classify_batch()와 _classify_single()에도 output_language를 전달해야 하므로, PROMPT를 run()에서 생성하여 전달하는 방식 추천.

### 주의
- texts 배열의 content는 OCR이므로 언어 변환하면 안 됨 (원문 그대로)
- description만 output_language 적용

---

## 2. P_HOOK — `core/pipeline/p_hook.py`

### run() 시그니처
```python
# 변경 전
async def run(p1_output, p3_output, p4_output, product_name="unknown", category="other", api_key=None):

# 변경 후
async def run(p1_output, p3_output, p4_output, product_name="unknown", category="other", api_key=None, output_language="ko"):
```

### PROMPT 변경
PROMPT 맨 끝(JSON으로 응답: 앞)에 추가:
```
All text output (hook_summary, hook_promise, weakness, hook_verdict_reason) must be in {output_language}.
```
run()에서 prompt 포맷 시 output_language 전달.

---

## 3. P_SCENE — `core/pipeline/p_scene.py`

### run() 시그니처
```python
# 변경 전
async def run(p3_output, p4_output, p10_output=None, p2_output=None, api_key=None):

# 변경 후
async def run(p3_output, p4_output, p10_output=None, p2_output=None, api_key=None, output_language="ko"):
```

### PROMPT 변경
프롬프트에 추가:
```
All text output (description, role, transition_intent) must be in {output_language}.
```

---

## 4. orchestrator.py — 호출부 변경

```python
# P4_CLASSIFY
"P4_CLASSIFY": lambda video_path, output_dir, config, input_data: p04_classify.run(
    str(Path(output_dir) / "frames"),
    input_data.get("timestamps", []),
    api_key=config.gemini_api_key,
    output_language=config.output_language,  # 추가
),

# P_HOOK
"P_HOOK": lambda video_path, output_dir, config, input_data: p_hook.run(
    p1_output=input_data.get("p1_output"),
    p3_output=input_data.get("p3_output"),
    p4_output=input_data.get("p4_output"),
    product_name=input_data.get("product_name", "unknown"),
    category=input_data.get("category", "other"),
    api_key=config.gemini_api_key,
    output_language=config.output_language,  # 추가
),

# P_SCENE
"P_SCENE": lambda video_path, output_dir, config, input_data: p_scene.run(
    p3_output=input_data.get("p3_output"),
    p4_output=input_data.get("p4_output"),
    p10_output=input_data.get("p10_output"),
    p2_output=input_data.get("p2_output"),
    api_key=config.gemini_api_key,
    output_language=config.output_language,  # 추가
),
```

orchestrator.py의 직접 호출부(run_pipeline 함수 안)도 동일하게 확인해서 output_language 추가.

---

## 수용 기준

### 자동 검증
```bash
python3 -c "import ast, pathlib; [ast.parse(p.read_text()) for p in pathlib.Path('core').rglob('*.py') if '__pycache__' not in str(p)]; print('OK')"
```

### 기능 검증
```bash
# output_language 파라미터 존재 확인
python3 -c "
import inspect
from core.pipeline import p04_classify, p_hook, p_scene
for mod in [p04_classify, p_hook, p_scene]:
    sig = inspect.signature(mod.run)
    assert 'output_language' in sig.parameters, f'{mod.__name__} missing output_language'
    print(f'{mod.__name__}.run: output_language OK')
"
```

### 수정 금지
- `core/pipeline/p13_evaluate.py` (이미 지원)
- `core/pipeline/p12_build.py` (이미 지원)
- `frontend/**`
- `backend/app/config.py`
