# R96-A: P4 OCR 강화 — Flash 업그레이드 + 텍스트 배열 추출

> 작성: 브릿지
> 선행: 없음 (독립 태스크)
> 후행: R96-B (BlockType), R96-C (P_HOOK 강화), R96-D (코칭탭)

---

## 목적

P4(프레임 분류)의 텍스트 추출을 강화한다.
- Flash Lite → **Flash**로 모델 업그레이드 (OCR 정확도 향상)
- `text_content: str | None` 단일 → `texts: list[FrameText]` 배열 (다중 텍스트, 크기/강조도 포함)
- P4는 **팩트 수집기** — 해석/판단은 하지 않음

### 테스트 근거 (2026-03-31)
- Flash Lite: "겨울철외" (오타) / text_position 부정확
- Flash: "겨울참외" (정확) / position·emphasis 정확
- 비용 차이: 건당 ~$0.005 추가 (허용 범위)

---

## 변경 파일 (3개)

| 파일 | 변경 내용 |
|------|----------|
| `core/schemas/pipeline.py` | FrameText 모델 추가, ClassifyFrame에 texts 필드 추가 |
| `core/pipeline/p04_classify.py` | 모델 Flash로 변경, 프롬프트 + 응답 스키마 변경 |
| `core/pipeline/p12_build.py` | texts 배열에서 text_content/text_position 참조 방식 변경 |

---

## 1. 스키마 변경 — `core/schemas/pipeline.py`

### 추가: FrameText 모델

```python
class FrameText(BaseModel):
    """프레임 내 개별 텍스트 요소."""
    content: str = Field(description="텍스트 내용 (그대로 추출)")
    position: str = Field(default="center", description="top / center / bottom")
    size: str = Field(default="medium", description="large / medium / small")
    emphasis: str | None = Field(default=None, description="bold, color, outline 등 (없으면 null)")
```

### 변경: ClassifyFrame

```python
class ClassifyFrame(BaseModel):
    timestamp: float
    shot_type: ShotType = Field(default=ShotType.UNKNOWN)
    has_product: bool = Field(default=False)
    has_person: bool = Field(default=False)
    description: str = Field(default="")
    # 기존 (하위 호환 유지)
    text_content: str | None = Field(default=None, description="[레거시] 첫 번째 텍스트 또는 전체 병합")
    text_position: str | None = Field(default=None, description="[레거시] 대표 위치")
    # 신규
    texts: list[FrameText] = Field(default_factory=list, description="프레임 내 모든 텍스트 요소")
```

### 하위 호환
- `text_content`, `text_position`은 유지 (deprecated, 기존 데이터/코드 호환)
- 새 데이터에서는 `texts` 배열 사용, `text_content`는 texts 병합값으로 자동 채움

---

## 2. P4 변경 — `core/pipeline/p04_classify.py`

### 모델 변경
```python
# 변경 전
MODEL = "gemini-2.5-flash-lite"

# 변경 후
MODEL = "gemini-2.5-flash"
```

### 프롬프트 변경
```python
PROMPT = """\
Analyze each frame. Return JSON array.

Per frame:
- timestamp: float (provided)
- shot_type: closeup(>60%) / medium(30-60%) / wide(<30%) / overhead / pov
- has_product: true/false — is a product or product packaging visible?
- has_person: true/false — is a person (face or body) visible?
- description: What is shown in this frame? (1 sentence, 한국어)
  - 객관적으로 보이는 것만 서술 (해석/판단 금지)
  - 예: "참외 단면 클로즈업, 과즙이 흐름", "여성이 제품을 손에 들고 카메라를 봄"
  - 제품명이 보이면 포함, 안 보이면 일반 명사 사용
- texts: 화면에 표시된 모든 텍스트를 배열로 추출. 각 항목:
  - content: 텍스트 내용 (그대로 추출, 장식용 텍스트/로고/워터마크 제외)
  - position: 텍스트 위치 — top / center / bottom
  - size: 텍스트 크기 — large / medium / small
  - emphasis: 강조 방식 — bold / color / outline / glow 등 (없으면 null)
  텍스트가 없으면 빈 배열 []
"""
```

### 응답 스키마 변경
```python
_RESPONSE_SCHEMA = {
    "type": "ARRAY",
    "items": {
        "type": "OBJECT",
        "properties": {
            "timestamp": {"type": "NUMBER"},
            "shot_type": {
                "type": "STRING",
                "enum": ["closeup", "medium", "wide", "overhead", "pov"],
            },
            "has_product": {"type": "BOOLEAN"},
            "has_person": {"type": "BOOLEAN"},
            "description": {"type": "STRING"},
            "texts": {
                "type": "ARRAY",
                "items": {
                    "type": "OBJECT",
                    "properties": {
                        "content": {"type": "STRING"},
                        "position": {"type": "STRING"},
                        "size": {"type": "STRING"},
                        "emphasis": {"type": "STRING"},
                    },
                    "required": ["content", "position", "size"],
                },
            },
        },
        "required": [
            "timestamp",
            "shot_type",
            "has_product",
            "has_person",
            "description",
            "texts",
        ],
    },
}
```

### 기본값 변경
```python
_DEFAULT_FRAME = {
    "shot_type": "unknown",
    "has_product": False,
    "has_person": False,
    "description": "",
    "text_content": None,
    "text_position": None,
    "texts": [],
}
```

### 파싱 후 레거시 필드 자동 채움
`_classify_batch()` 및 `_classify_single()`에서 ClassifyFrame 생성 직후:

```python
# texts → text_content/text_position 레거시 호환 채움
if frame.texts and not frame.text_content:
    frame.text_content = " ".join(t.content for t in frame.texts)
    frame.text_position = frame.texts[0].position if frame.texts else None
```

---

## 3. P12 참조 변경 — `core/pipeline/p12_build.py`

### 영향 받는 부분 (4곳)

**① 줄 120~121: text_usage 산출**
```python
# 변경 전
text_frames = [f for f in scene_p4 if f.text_content]

# 변경 후 (동일 동작 — text_content 레거시 호환 유지되므로 변경 불필요)
# 단, texts 배열 기반으로도 동작하도록 보강:
text_frames = [f for f in scene_p4 if f.texts or f.text_content]
```

**② 줄 636: first_p4.text_content**
```python
# 변경 불필요 — 레거시 호환 필드 유지
```

**③ 줄 682~687: hook_facts 텍스트 정보**
```python
# 변경 전
has_text_at_0s = first_p4.text_content is not None if first_p4 else False
text_content_at_0s = first_p4.text_content if first_p4 else None
text_position_at_0s = first_p4.text_position if first_p4 else None

# 변경 후 (texts 우선 사용)
has_text_at_0s = bool(first_p4.texts) if first_p4 else False
text_content_at_0s = " ".join(t.content for t in first_p4.texts) if first_p4 and first_p4.texts else (first_p4.text_content if first_p4 else None)
text_position_at_0s = first_p4.texts[0].position if first_p4 and first_p4.texts else (first_p4.text_position if first_p4 else None)
```

**④ 줄 726~727: hook_facts에 전달** — 변경 불필요 (변수명 동일)

---

## 수용 기준

### 자동 검증
```bash
# Python 구문
python3 -c "
import ast, pathlib
[ast.parse(p.read_text()) for p in pathlib.Path('core').rglob('*.py') if '__pycache__' not in str(p)]
print('OK')
"

# 스키마 임포트
python3 -c "from core.schemas.pipeline import FrameText, ClassifyFrame, ClassifyOutput; print('OK')"

# P4 임포트
python3 -c "from core.pipeline.p04_classify import PROMPT, MODEL; assert MODEL == 'gemini-2.5-flash'; print('OK')"
```

### 기능 검증
1. 기존 ClassifyFrame 데이터 (texts 없음) → 정상 로드, texts=[] 기본값
2. 새 P4 실행 → texts 배열에 텍스트 내용+위치+크기+강조 포함
3. text_content 레거시 필드 자동 채움 확인
4. P12 text_usage 계산 정상 동작

### 수정 금지 파일
- `core/schemas/recipe.py`
- `core/pipeline/p13_evaluate.py`
- `frontend/**`
- `backend/app/config.py`
