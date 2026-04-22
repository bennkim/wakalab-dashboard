# R82: P4 CLASSIFY 재설계 — description + text_content + text_position

## 목적
P4 프레임별 분류에 description(프레임 내용 설명), text_content(자막 텍스트 추출), text_position(자막 위치)을 추가하고, 불필요한 필드(color_tone, text_usage)를 제거한다.

## 현재 P4 출력 (프레임당 7필드)
```json
{
  "timestamp": 2.0,
  "shot_type": "closeup",
  "color_tone": "warm",       // ← 삭제
  "text_usage": "moderate",   // ← 삭제
  "has_text": true,           // ← 삭제 (text_content로 대체)
  "has_product": true,
  "has_person": false
}
```

## 새 P4 출력 (프레임당 6필드)
```json
{
  "timestamp": 2.0,
  "shot_type": "closeup",
  "has_product": true,
  "has_person": false,
  "description": "참외 단면 클로즈업, 과즙이 흐름",
  "text_content": "당도 2배",
  "text_position": "center"
}
```

---

## 수정 파일

### 1. `core/schemas/pipeline.py` — ClassifyFrame 스키마 변경

```python
class ClassifyFrame(BaseModel):
    timestamp: float
    shot_type: str = "unknown"        # closeup / medium / wide / overhead / pov
    has_product: bool = False
    has_person: bool = False
    description: str = ""             # 프레임 내용 설명 (1문장, 한국어)
    text_content: str | None = None   # 자막 텍스트 (없으면 null)
    text_position: str | None = None  # top / center / bottom / full / none (없으면 null)
```

삭제 필드: `color_tone`, `text_usage`, `has_text`

### 하위 호환성
- `has_text`를 참조하는 코드 → `text_content is not None`으로 대체
- `color_tone`을 참조하는 코드 → 삭제 또는 기본값
- `text_usage`를 참조하는 코드 → 삭제 또는 기본값

### 2. `core/pipeline/p04_classify.py` — 프롬프트 변경

현재 프롬프트:
```
Classify each frame. Return JSON array.
Per frame:
- timestamp: float
- shot_type: closeup / medium / wide / overhead / pov
- color_tone: warm / cool / neutral / high_contrast / pastel
- text_usage: heavy / moderate / minimal / none
- has_text: true/false
- has_product: true/false
- has_person: true/false
```

새 프롬프트:
```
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
- text_content: 화면에 표시된 텍스트/자막을 그대로 추출 (없으면 null)
  - 예: "당도 2배", "지금 바로 주문!", null
  - 장식용 텍스트(로고, 워터마크)는 제외
  - 여러 줄이면 줄바꿈 없이 이어서 작성
- text_position: 텍스트 위치 — top / center / bottom / full / none
  - top: 화면 상단 1/3
  - center: 화면 중앙
  - bottom: 화면 하단 1/3
  - full: 화면 전체 또는 여러 위치에 걸침
  - none: 텍스트 없음
```

### response_schema 변경
```python
FRAME_SCHEMA = {
    "type": "ARRAY",
    "items": {
        "type": "OBJECT",
        "properties": {
            "timestamp": {"type": "NUMBER"},
            "shot_type": {"type": "STRING"},
            "has_product": {"type": "BOOLEAN"},
            "has_person": {"type": "BOOLEAN"},
            "description": {"type": "STRING"},
            "text_content": {"type": "STRING"},
            "text_position": {"type": "STRING"},
        },
        "required": ["timestamp", "shot_type", "has_product", "has_person", "description"],
    },
}
```

### _DEFAULT_FRAME 변경
```python
_DEFAULT_FRAME = {
    "shot_type": "unknown",
    "has_product": False,
    "has_person": False,
    "description": "",
    "text_content": None,
    "text_position": None,
}
```

### 3. `core/pipeline/p12_build.py` — 참조 변경

`has_text` 참조 → `text_content is not None`
`color_tone` 참조 → 삭제 또는 기본값 "neutral"
`text_usage` 참조 → 삭제

씬 production에서:
```python
# 기존: dominant_color_tone 계산
# 새: 삭제 (RecipeProduction에서 color_tone 필드 제거 또는 기본값)

# 기존: text_usage 다수결
# 새: text_content가 있는 프레임 비율로 계산
text_frames = [f for f in scene_frames if f.text_content]
text_ratio = len(text_frames) / len(scene_frames)
text_usage = "heavy" if text_ratio > 0.7 else "moderate" if text_ratio > 0.3 else "none"
```

### 4. hook_facts 참조 변경 (`core/pipeline/p12_build.py`)

```python
# 기존
has_text_at_0s = first_p4.has_text
text_usage_at_0s = first_p4.text_usage

# 새
has_text_at_0s = first_p4.text_content is not None
text_content_at_0s = first_p4.text_content  # hook_facts에 추가
text_position_at_0s = first_p4.text_position
```

HookFacts 스키마에도 반영:
- `text_usage_at_0s` → `text_content_at_0s: str | None`
- `text_position_at_0s: str | None` 추가

### 5. 기타 참조 코드 검색 후 수정

```bash
grep -rn "has_text\|color_tone\|text_usage" core/ --include="*.py" | grep -v __pycache__
```

모든 참조를 새 필드에 맞게 업데이트.

---

## description 프롬프트 설계 원칙

P4의 description은 **객관적 사실만** 서술:
- ✅ "참외 단면 클로즈업, 과즙이 흐름"
- ✅ "여성이 제품을 손에 들고 카메라를 봄"
- ✅ "하얀 배경에 '1.5kg 1만원대' 텍스트"
- ❌ "제품의 신선함을 강조하는 장면" (해석 — 이건 씬 description에서)
- ❌ "매력적인 연출" (판단 — 이건 코칭에서)

**왜 이렇게?**
- P4 description = 팩트 수집 (매번 동일)
- 씬 description = 맥락 해석 (별도 Phase에서 LLM)
- 코칭 = 평가/제안 (P13에서)

---

## 수정 금지
- `core/pipeline/p01_stt.py` — 건드리지 않음
- `core/pipeline/p02_scan.py` — 건드리지 않음
- `core/pipeline/p03_extract.py` — 건드리지 않음
- `core/pipeline/p07_product.py` — 건드리지 않음
- `core/pipeline/p10_script.py` — 건드리지 않음
- `core/pipeline/p13_evaluate.py` — 건드리지 않음
- `core/orchestrator.py` — 건드리지 않음
- `frontend/` — 프론트 수정 없음

## 수용 기준
- [ ] ClassifyFrame 스키마: 6필드 (shot_type, has_product, has_person, description, text_content, text_position)
- [ ] P4 프롬프트: description + text_content + text_position 요청
- [ ] has_text/color_tone/text_usage 참조 전부 수정
- [ ] `python -m py_compile core/pipeline/p04_classify.py` 통과
- [ ] `python -m py_compile core/pipeline/p12_build.py` 통과
- [ ] `python -m py_compile core/schemas/pipeline.py` 통과
- [ ] 기존 파이프라인 동작에 영향 없음
- [ ] git commit (배포 안 함)

## 예상 공수
- 스키마 변경: 15분
- P4 프롬프트: 20분
- P12 참조 수정: 30분
- 기타 참조: 15분
- **총: 1~1.5시간**
