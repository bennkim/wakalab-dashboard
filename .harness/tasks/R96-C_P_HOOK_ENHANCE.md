# R96-C: P_HOOK 훅 구간 심층 분석 강화

> 작성: 브릿지
> 선행: R96-A (P4 OCR 강화) ✅ 완료
> 후행: R96-D (코칭탭)

---

## 목적

P_HOOK이 훅 구간을 **영상 어텐션만으로 판단하지 않도록** 강화한다.
- P4의 강화된 OCR 데이터(texts 배열)를 활용
- 텍스트 전략 분류 추가 (희소성, 가격, 긴급성 등)
- 제품 비주얼 매력도 평가
- 종합 판정: 에너지 + 텍스트 + 비주얼 + 소구 → "이 훅이 왜 작동하는가"

### 핵심 관점 (주인님 지시)
> 영상 어텐션만 보는 것보다는 영상 내 제목, 효과로 훅을 할 수 있다.
> 에너지가 낮고 변화량이 적어도, 참외가 좋아보이도록 집중 보여주고 타이틀을 강조하면 훅이 성립한다.

---

## 변경 파일 (3개)

| 파일 | 변경 내용 |
|------|----------|
| `core/schemas/pipeline.py` | HookJudgment에 text_strategy, visual_appeal, hook_verdict 필드 추가 |
| `core/pipeline/p_hook.py` | P4 texts 배열 활용, 프롬프트 강화, 응답 스키마 확장 |
| `core/schemas/recipe.py` | HookFacts에 text_strategies, visual_appeal, hook_verdict 필드 추가 |

---

## 1. 스키마 변경

### core/schemas/pipeline.py — HookJudgment 확장

```python
class HookJudgment(BaseModel):
    # 기존 필드 (유지)
    hook_end_sec: float
    script_hook_type: str | None = None
    visual_hook_type: str = "static_talk"
    hook_summary: str = ""
    hook_promise: str = ""
    weakness: str | None = None
    
    # 신규 필드
    text_strategies: list[dict] = Field(
        default_factory=list,
        description='훅 구간 텍스트 전략 [{content, strategy}]. strategy: scarcity/price/urgency/authority/benefit/question/shock/none'
    )
    visual_appeal: str | None = Field(
        default=None,
        description='제품 비주얼 매력도: strong/moderate/weak/none'
    )
    hook_verdict: str = Field(
        default="unknown",
        description='종합 훅 판정: effective/partial/weak. 에너지+텍스트+비주얼+소구 종합'
    )
    hook_verdict_reason: str = Field(
        default="",
        description='판정 근거 1문장'
    )
```

### core/schemas/recipe.py — HookFacts 확장

```python
class HookFacts(BaseModel):
    # 기존 필드 전부 유지
    ...
    
    # 신규 (P_HOOK 강화 결과)
    text_strategies: list[dict] = Field(default_factory=list, description="훅 구간 텍스트 전략")
    visual_appeal: str | None = None
    hook_verdict: str = "unknown"
    hook_verdict_reason: str = ""
```

---

## 2. P_HOOK 변경 — `core/pipeline/p_hook.py`

### 2-1. `_build_hook_input()` — P4 texts 배열 활용

```python
# 변경 전 (줄 108~118)
frames_first_10: list = []
if p4_output and p4_output.frames:
    frames_first_10 = [
        {
            "t": f.timestamp,
            "shot_type": f.shot_type,
            "has_product": f.has_product,
            "has_person": f.has_person,
            "description": f.description,
            "text_content": f.text_content,
            "text_position": f.text_position,
        }
        for f in p4_output.frames if f.timestamp <= 10.0
    ]

# 변경 후
frames_first_10: list = []
if p4_output and p4_output.frames:
    frames_first_10 = [
        {
            "t": f.timestamp,
            "shot_type": f.shot_type,
            "has_product": f.has_product,
            "has_person": f.has_person,
            "description": f.description,
            "texts": [
                {"content": t.content, "position": t.position, "size": t.size, "emphasis": t.emphasis}
                for t in f.texts
            ] if f.texts else [],
            # 레거시 호환
            "text_content": f.text_content,
        }
        for f in p4_output.frames if f.timestamp <= 10.0
    ]
```

### 2-2. 프롬프트 변경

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
   - 최대 3.5초. 3.5초를 넘으면 그건 훅이 아니라 본문 시작
   - word timestamp를 참고하여 정확한 끝 시점을 초 단위로 지정
   - 제품 설명, 성분 나열은 훅이 아님 — 호기심/충격/공감을 유발하는 부분까지만

2. script_hook_type: 대본 훅 유형 (나레이션 없으면 null)
   - pain_trigger / belief_break / specific_number / provocative / curiosity_gap
   - authority_intro / target_callout / story_open / result_first

3. visual_hook_type: 영상 훅 유형
   - face_closeup / text_first / product_reveal / action_start
   - before_after / scene_change / static_talk / pattern_break

4. hook_summary: 이 훅이 어떻게 작동하는가 (대본 × 영상 × 텍스트 × 에너지 교차 분석, 2~3문장)

5. hook_promise: 훅이 시청자에게 한 약속 (1문장)

6. weakness: 훅의 약한 부분 (없으면 null)

7. text_strategies: 훅 구간의 화면 텍스트별 전략 분석 (배열)
   - 각 텍스트에 대해: content(원문), strategy(전략 유형)
   - strategy 유형: scarcity(희소성/수량한정), price(가격/할인), urgency(긴급/시간한정), 
     authority(전문가/인증), benefit(효과/혜택), question(질문/호기심), shock(충격/반전), none(전략 없음)
   - 화면에 텍스트가 없으면 빈 배열 []
   - 예: [{"content": "200박스 한정", "strategy": "scarcity"}, {"content": "1만원대 특가", "strategy": "price"}]

8. visual_appeal: 제품 비주얼 매력도
   - strong: 제품이 매력적으로 보임 (클로즈업, 조명, 질감 등)
   - moderate: 제품이 보이지만 특별한 연출 없음
   - weak: 제품이 잘 안 보이거나 매력 없음
   - none: 제품 미노출

9. hook_verdict: 종합 훅 판정
   - effective: 훅 성립 (에너지/텍스트/비주얼/소구 중 2개 이상 강함)
   - partial: 부분 성립 (1개만 강함, 나머지 보완 필요)
   - weak: 훅 약함 (전반적으로 약함)
   - 주의: 에너지가 낮아도 텍스트 전략이 강하거나 제품 비주얼이 매력적이면 effective 가능

10. hook_verdict_reason: 판정 근거 1문장
   - 예: "에너지는 낮지만 희소성+가격 텍스트와 참외 클로즈업으로 훅 성립"

JSON으로 응답:"""
```

### 2-3. 응답 스키마 변경

```python
_RESPONSE_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "hook_end_sec": {"type": "NUMBER"},
        "script_hook_type": {"type": "STRING"},
        "visual_hook_type": {"type": "STRING"},
        "hook_summary": {"type": "STRING"},
        "hook_promise": {"type": "STRING"},
        "weakness": {"type": "STRING"},
        "text_strategies": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "content": {"type": "STRING"},
                    "strategy": {"type": "STRING"},
                },
                "required": ["content", "strategy"],
            },
        },
        "visual_appeal": {"type": "STRING"},
        "hook_verdict": {"type": "STRING"},
        "hook_verdict_reason": {"type": "STRING"},
    },
    "required": [
        "hook_end_sec", "visual_hook_type", "hook_summary",
        "text_strategies", "visual_appeal", "hook_verdict", "hook_verdict_reason",
    ],
}
```

### 2-4. run() 결과 매핑

HookJudgment 생성 시 신규 필드 포함:
```python
result = HookJudgment(
    hook_end_sec=parsed.get("hook_end_sec", 3.0),
    script_hook_type=parsed.get("script_hook_type"),
    visual_hook_type=parsed.get("visual_hook_type", "static_talk"),
    hook_summary=parsed.get("hook_summary", ""),
    hook_promise=parsed.get("hook_promise", ""),
    weakness=parsed.get("weakness"),
    text_strategies=parsed.get("text_strategies", []),
    visual_appeal=parsed.get("visual_appeal"),
    hook_verdict=parsed.get("hook_verdict", "unknown"),
    hook_verdict_reason=parsed.get("hook_verdict_reason", ""),
)
```

---

## 3. P12 HookFacts 매핑 — `core/pipeline/p12_build.py`

P12의 `_build_hook_facts()` 또는 hook_analysis 조립 부분에서 신규 필드를 HookFacts에 전달:

```python
# P_HOOK 결과에서 신규 필드 매핑
text_strategies=hook_judgment.text_strategies,
visual_appeal=hook_judgment.visual_appeal,
hook_verdict=hook_judgment.hook_verdict,
hook_verdict_reason=hook_judgment.hook_verdict_reason,
```

해당 코드 위치: P12에서 HookFacts를 조립하는 곳 (현재 hook_summary, hook_promise, weakness를 매핑하는 바로 아래)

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
python3 -c "
from core.schemas.pipeline import HookJudgment
h = HookJudgment(hook_end_sec=3.0, visual_hook_type='text_first', hook_summary='test')
assert hasattr(h, 'text_strategies')
assert hasattr(h, 'visual_appeal')
assert hasattr(h, 'hook_verdict')
print('HookJudgment OK')
"

python3 -c "
from core.schemas.recipe import HookFacts
h = HookFacts(has_narration=True)
assert hasattr(h, 'text_strategies')
assert hasattr(h, 'hook_verdict')
print('HookFacts OK')
"
```

### 기능 검증
1. 기존 HookJudgment 데이터 (신규 필드 없음) → 정상 로드 (기본값)
2. 기존 HookFacts 데이터 → 정상 로드 (기본값)
3. P_HOOK 프롬프트에 texts 배열 데이터가 포함되어 전달되는지 확인

### 수정 금지 파일
- `core/pipeline/p04_classify.py` (R96-A 완료)
- `core/pipeline/p13_evaluate.py` (R96-D에서 변경)
- `frontend/**` (R96-D에서 변경)
- `backend/app/config.py`
