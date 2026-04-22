# R96-D: P13 코칭 프롬프트 + 코칭탭 UI 재설계

> 작성: 브릿지
> 선행: R96-A ✅, R96-B ✅, R96-C (진행 중)
> 커밋: 2개 (백엔드 + 프론트엔드)

---

## 목적

P13 코칭을 **블록 타입별 맥락 평가** 중심으로 재설계한다.
- P13 프롬프트에 블록별 컨텍스트 (어텐션 avg, 텍스트 내용, 소구 타입) 전달
- Gemini가 블록 타입별 관점으로 코칭 (룰 기반 판정 없음)
- 코칭탭 UI를 5섹션으로 단순화

---

## 변경 파일 (3개)

| 파일 | 변경 내용 |
|------|----------|
| `core/pipeline/p13_evaluate.py` | `_build_recipe_summary()`에 블록별 컨텍스트 추가, 프롬프트 변경, block_coachings 출력 |
| `core/schemas/evaluation.py` | BlockCoaching 모델 추가, EvaluationOutput에 block_coachings 필드 추가 |
| `frontend/src/components/Report/tabs/TabCoaching.tsx` | 5섹션 구조로 재설계 |

---

## 1. 스키마 변경 — `core/schemas/evaluation.py`

### 추가: BlockCoaching

```python
class BlockCoaching(BaseModel):
    """P13에서 Gemini가 생성하는 블록별 맥락 코칭."""
    block_index: int = 0
    block_type: str = ""
    time_range: list[float] = Field(default_factory=list)
    attention_avg: float = 0.0
    verdict: str = ""  # "good" | "warning" | "needs_work"
    assessment: str = ""  # 현재 상태 평가 (맥락 기반)
    suggestion: str = ""  # 개선 제안 (없으면 빈 문자열)
```

### EvaluationOutput 변경

```python
class EvaluationOutput(BaseModel):
    model_config = {"extra": "ignore"}

    summary: str = ""
    strengths: list[dict] = Field(default_factory=list)
    improvements: list[dict] = Field(default_factory=list)
    positioning: dict = Field(default_factory=dict)
    block_coachings: list[BlockCoaching] = Field(default_factory=list, description="블록별 맥락 코칭 (R96)")
    core_persuasion: str = ""

    # 하위 호환: 기존 필드 유지
    block_evaluations: list[BlockEvaluation] = Field(default_factory=list)
```

---

## 2. P13 변경 — `core/pipeline/p13_evaluate.py`

### 2-1. `_build_recipe_summary()` — 블록별 컨텍스트 추가

blocks 리스트에 어텐션 avg와 텍스트 정보를 추가:

```python
# 블록 요약 — 기존 필드 + 컨텍스트 추가
blocks = []
attention_points = []
if full.get("visual", {}).get("rhythm", {}).get("attention_curve"):
    attention_points = full["visual"]["rhythm"]["attention_curve"].get("points", [])

for i, b in enumerate(full["script"].get("blocks", [])):
    tr = b.get("time_range", [0, 0])
    
    # 해당 블록 구간의 어텐션 평균 계산
    block_attention = [p["score"] for p in attention_points 
                       if tr[0] <= p["t"] < tr[1]]
    attn_avg = round(sum(block_attention) / len(block_attention), 1) if block_attention else 0
    
    # 해당 블록의 씬에서 텍스트 정보 수집
    block_scenes = [s for s in full.get("scenes", [])
                    if s.get("time_range") and s["time_range"][0] < tr[1] and s["time_range"][1] > tr[0]]
    
    blocks.append({
        "index": i,
        "block_type": b.get("block_type", ""),
        "time_range": tr,
        "text": b.get("text"),
        "summary": b.get("summary"),
        "persuasion_role": b.get("persuasion_role"),
        "alpha_emotion": b.get("alpha_emotion"),
        "position_slot": b.get("position_slot"),
        "hook_zone": b.get("hook_zone", False),
        "attention_avg": attn_avg,
    })
```

hook_analysis 도 summary에 포함:
```python
"hook_analysis": {
    "hook_verdict": full.get("hook_analysis", {}).get("hook_verdict"),
    "hook_verdict_reason": full.get("hook_analysis", {}).get("hook_verdict_reason"),
    "text_strategies": full.get("hook_analysis", {}).get("text_strategies", []),
    "visual_appeal": full.get("hook_analysis", {}).get("visual_appeal"),
    "script_hook_type": full.get("hook_analysis", {}).get("script_hook_type"),
},
```

### 2-2. 프롬프트 변경

```python
_LLM_PROMPT = """\
You are an expert video marketing coach. Analyze this recipe_json to provide block-level coaching.

## Context
- Product: {product_name} ({category_ko} > {sub_category_ko})
- Platform: {platform}
- Duration: {duration}s
- Output language: {output_language}

## Recipe JSON (summary):
{recipe_json}

## Your Task
Provide coaching in **{output_language}** as JSON.

### 블록별 맥락 코칭 (block_coachings) — 핵심!

각 블록에 대해 **블록 타입에 맞는 관점**으로 평가하세요.
블록 데이터에 block_type, attention_avg, alpha_emotion, hook_zone, position_slot이 포함되어 있습니다.

**블록 타입별 평가 관점:**

[benefit] 혜택/효능 구간
- 구체적 숫자나 경험담이 있는가
- "좋아요" 같은 추상적 표현만 있으면 약함
- 어텐션이 낮으면 전달력 부족

[demo] 제품 시연 구간
- 어텐션이 낮아도 자연스러움 (집중 시청 중)
- 제품 사용법이 명확하게 보이는가
- 시연 설득력에 집중

[proof] 입증/후기 구간
- 객관적 데이터/수치가 있는가
- 증거의 신뢰도 (출처 명시 여부)

[cta] 행동 유도 구간
- 어텐션 무관 — 전환 의도가 핵심
- "지금 구매" 같은 명확한 CTA가 있는가
- 긴급성/한정성 요소가 있는가

[pain_point] 고민 공감 구간
- 타겟의 실제 고민과 맞닿아 있는가
- 공감 유발 성공 여부
- 어텐션이 높아야 효과적

[social_proof] 반응/입소문 구간
- 실제 사용자 반응/후기가 있는가
- 양적 증거 (판매 수량, 리뷰 수 등)

[differentiation] 차별화 구간
- 경쟁 제품 대비 차별점이 명확한가
- 비교 대상이 구체적인가

[authority] 전문가 신뢰 구간
- 전문가/인증/자격 근거가 있는가
- 신뢰 요소의 구체성

[promotion] 프로모션 구간
- 가격/할인 정보가 명확한가
- 긴급성/희소성 요소

**훅 구간 블록 (hook_zone=true):**
- 어텐션만으로 판단하지 마라
- 화면 텍스트 전략(hook_analysis.text_strategies)과 비주얼 매력도(visual_appeal)도 함께 고려
- 에너지 낮아도 텍스트/비주얼이 강하면 훅 성립 가능
- hook_analysis.hook_verdict와 hook_verdict_reason을 참고하되, 코칭은 더 구체적으로

**verdict 기준:**
- "good": 해당 블록 타입의 목적을 잘 달성
- "warning": 부분적 달성, 보완 필요
- "needs_work": 목적 미달성, 즉시 개선 필요

{{
  "summary": "종합 평가 2~3문장. 정량 근거 포함.",
  "strengths": [
    {{"fact": "데이터 팩트", "comment": "왜 효과적인지"}}
  ],
  "improvements": [
    {{"fact": "팩트", "comment": "왜 필요한지", "suggestion": "구체적 개선안"}}
  ],
  "block_coachings": [
    {{
      "block_index": 0,
      "block_type": "pain_point",
      "time_range": [0, 3.5],
      "attention_avg": 45.0,
      "verdict": "good",
      "assessment": "고민 공감 구간 — 타겟 직장인의 피로감을 정확히 짚음. 어텐션 45는 이 타입에서 양호.",
      "suggestion": ""
    }},
    {{
      "block_index": 1,
      "block_type": "benefit",
      "time_range": [3.5, 12.0],
      "attention_avg": 38.0,
      "verdict": "warning",
      "assessment": "혜택 설명이 '좋아요' 수준. 구체적 수치 없이 추상적 표현만 사용.",
      "suggestion": "'2주 만에 피로감 30% 감소' 같은 구체적 수치 추가 권장"
    }}
  ],
  "core_persuasion": "핵심 설득 공식 한 문장",
  "positioning": {{
    "unique_angle": "차별화 접근 각도",
    "why_it_works": "왜 효과적인지"
  }}
}}

## Output Rules
- 영어 필드명 절대 노출 금지 — 한국어로 번역
- 일반적인 숏폼 조언 금지 — 이 영상 데이터에서만 발견되는 구체적 사실만
- 강점/개선 각 3개 이내
- block_coachings: 모든 블록에 대해 반드시 1개씩 생성
"""
```

### 2-3. 응답 스키마 변경

```python
"block_coachings": {
    "type": "ARRAY",
    "items": {
        "type": "OBJECT",
        "properties": {
            "block_index": {"type": "INTEGER"},
            "block_type": {"type": "STRING"},
            "time_range": {"type": "ARRAY", "items": {"type": "NUMBER"}},
            "attention_avg": {"type": "NUMBER"},
            "verdict": {"type": "STRING"},
            "assessment": {"type": "STRING"},
            "suggestion": {"type": "STRING"},
        },
        "required": ["block_index", "block_type", "verdict", "assessment"],
    },
},
```

기존 `block_evaluations` 스키마는 제거 (하위 호환은 EvaluationOutput의 extra="ignore"로 처리).

### 2-4. run() 결과 매핑

```python
output = EvaluationOutput(
    summary=llm_result.get("summary", ""),
    strengths=llm_result.get("strengths", []),
    improvements=llm_result.get("improvements", []),
    positioning=llm_result.get("positioning", {}),
    block_coachings=llm_result.get("block_coachings", []),
    core_persuasion=llm_result.get("core_persuasion", ""),
)
```

---

## 3. 프론트엔드 — `TabCoaching.tsx`

### 새 구조 (5섹션)

```tsx
export default function TabCoaching({ data, seekTo }: Props) {
  const evaluation = data.evaluation;
  if (!evaluation) return null;

  const coachings = evaluation.block_coachings ?? [];
  const strengths = evaluation.strengths ?? [];
  const improvements = evaluation.improvements ?? [];

  return (
    <div className="space-y-3">
      {/* ❶ 종합 진단 */}
      <SummarySection summary={evaluation.summary} corePersuation={evaluation.core_persuasion} />

      {/* ❷ 블록별 맥락 코칭 — 핵심 */}
      <BlockCoachingSection coachings={coachings} seekTo={seekTo} />

      {/* ❸ 잘한 점 */}
      <StrengthsSection strengths={strengths} />

      {/* ❹ 개선 포인트 */}
      <ImprovementsSection improvements={improvements} />

      {/* ❺ 제작가이드 버튼 */}
      <GuideButton id={id} />
    </div>
  );
}
```

### ❷ BlockCoachingSection 상세

```tsx
function BlockCoachingSection({ coachings, seekTo }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-4">
      <p className="text-sm font-semibold text-gray-500 mb-2">📋 블록별 코칭</p>
      <div className="space-y-2">
        {coachings.map((c, i) => (
          <div key={i} className={`border rounded-lg p-3 ${verdictStyle(c.verdict)}`}>
            <div className="flex items-center gap-2 mb-1">
              {/* verdict 아이콘 */}
              <span>{verdictIcon(c.verdict)}</span>
              {/* block_type 라벨 */}
              <span className="text-xs px-2 py-0.5 rounded-full"
                    style={{ backgroundColor: `${BLOCK_EVAL_COLORS[c.block_type]}18`, 
                             color: BLOCK_EVAL_COLORS[c.block_type] }}>
                {getBlockLabel(c.block_type, lang)}
              </span>
              {/* 시간 범위 + seekTo */}
              {c.time_range && seekTo && (
                <button className="text-xs text-indigo-500 hover:underline"
                        onClick={() => seekTo(c.time_range[0])}>
                  {formatTime(c.time_range[0])}~{formatTime(c.time_range[1])}
                </button>
              )}
              {/* 어텐션 avg */}
              {c.attention_avg > 0 && (
                <span className="text-xs text-gray-400">avg {c.attention_avg}</span>
              )}
            </div>
            <p className="text-sm text-gray-700">{c.assessment}</p>
            {c.suggestion && (
              <p className="text-xs text-blue-600 mt-1">💡 {c.suggestion}</p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

// verdict별 스타일
function verdictStyle(verdict: string): string {
  switch (verdict) {
    case 'good': return 'border-green-200 bg-green-50';
    case 'warning': return 'border-amber-200 bg-amber-50';
    case 'needs_work': return 'border-red-200 bg-red-50';
    default: return 'border-gray-100';
  }
}

function verdictIcon(verdict: string): string {
  switch (verdict) {
    case 'good': return '✅';
    case 'warning': return '⚠️';
    case 'needs_work': return '🔴';
    default: return '📋';
  }
}
```

### 삭제 항목
- `RISK_PRESCRIPTIONS` dict 전체
- `recipe_eval` 섹션 (구조 개선안)
- `structure` 섹션 (구간별 코칭 — hook/body/cta)
- 리스크 존 처방 섹션
- 스타일 분류 텍스트
- `SegmentSection` 컴포넌트

### 하위 호환
- `block_coachings`가 없는 기존 데이터 → coachings=[] → 블록 코칭 섹션 미표시
- 기존 block_evaluations는 표시하지 않음 (UI에서 참조 제거)
- strengths/improvements는 기존과 동일하므로 문제 없음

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
from core.schemas.evaluation import BlockCoaching, EvaluationOutput
e = EvaluationOutput()
assert hasattr(e, 'block_coachings')
print('OK')
"

# 프론트엔드 빌드
cd frontend && npm run build
```

### 기능 검증
1. 기존 분석 결과 (block_coachings 없음) → 코칭탭 크래시 없이 렌더링
2. 신규 분석 결과 → 블록별 verdict + assessment + suggestion 정상 표시
3. verdict별 색상 (green/amber/red) 정상 적용
4. seekTo 클릭 시 해당 시간으로 이동

### 수정 금지 파일
- `core/pipeline/p04_classify.py` (R96-A)
- `core/pipeline/p_hook.py` (R96-C)
- `core/pipeline/p12_build.py` (R96-A/C)
- `backend/app/config.py`
