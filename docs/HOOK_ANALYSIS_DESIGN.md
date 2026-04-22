# WakaLab 훅 분석 설계 (2026-03-28)

## 1. 설계 철학

**P12 = 팩트 수집기** (정량, 매번 동일)
**P13 = 팩트 해석기** (문장형 종합평가, 팩트 기반)

- 등급(strong/weak) 매기지 않음
- 체크리스트 pass/fail 하지 않음
- 분류 + 팩트 → 데이터 근거 있는 문장 평가

---

## 2. 훅 유형 분류 (Enum)

### ScriptHookType (대본 훅 유형) — 9종

| enum | 설명 | 판별 예시 |
|------|------|-----------|
| `pain_trigger` | 결핍/고통 찌르기 | "다이어트 5년 해도 안 빠지는 이유" |
| `belief_break` | 상식 부수기, 반전 | "운동 안 해도 살 빠집니다" |
| `specific_number` | 구체적 숫자 제시 | "2주 만에 5kg 빼는 법" |
| `provocative` | 도발/금지어/손실 회피 | "이거 모르면 평생 못 법니다" |
| `curiosity_gap` | 궁금증 유발 / 방법 예고 | "이거 알면 인생 바뀝니다", "3가지만 알면 됩니다" |
| `authority_intro` | 전문가/자격/실적/직접 선언 | "의사인 제가 직접 써봤습니다" |
| `target_callout` | 명확한 타겟 지목 / 직접 질문 | "매일 야식 먹는 30대 직장인", "혹시 ~하고 계세요?" |
| `story_open` | 스토리 시작 (에피소드) | "어제 친정엄마한테 등짝 맞을 뻔" |
| `result_first` | 결과/변화 먼저 보여줌 | "이렇게 됐습니다" (과정은 뒤에) |

#### 경계 케이스 판별 가이드
- **pain_trigger vs curiosity_gap**: 고통 직접 언급 → pain, 고통 없이 궁금증만 → curiosity
- **belief_break vs provocative**: 상식 반전 → belief, 손실 회피/도발 → provocative
- **target_callout vs pain_trigger**: 대상 지목이 핵심 → target, 고통이 핵심 → pain
- **curiosity_gap vs authority_intro**: 답을 안 줌 → curiosity, 자격/실적 먼저 → authority

### VisualHookType (영상 훅 유형) — 8종

| enum | 설명 | P4 판별 조건 |
|------|------|-------------|
| `face_closeup` | 인물 클로즈업 시작 | has_person + shot_type=closeup |
| `text_first` | 텍스트 자막 먼저 | has_text=true + has_person=false |
| `product_reveal` | 제품/결과물 바로 등장 | has_product=true (첫 프레임) |
| `action_start` | 움직임/동작/줌으로 시작 | edge_diff 상위 (첫 3초) |
| `before_after` | 전후 비교/화면 분할 | 씬 경계가 첫 3초 내 존재 + 대비 |
| `scene_change` | 빠른 씬 전환 | 첫 3초 내 씬 경계 2개 이상 |
| `static_talk` | 정적 화면 + 말하기 | has_person + edge_diff 하위 |
| `pattern_break` | 예상 깨는 시각 요소 | color_diff 급등 (첫 프레임) |

**VisualHookType은 P4 + P3 데이터로 룰 기반 판정 (P12에서 코드로 계산)**

---

## 3. 팩트 수집 (P12 — 정량, API 호출 없음)

P12 BUILD에서 기존 데이터를 조합하여 `hook_facts` 객체 생성:

### 나레이션 있는 영상
```json
{
  "has_narration": true,
  "script_hook_type": "pain_trigger",
  "visual_hook_type": "face_closeup",
  "facts": {
    "first_sentence_length": 22,
    "first_block_end_sec": 2.3,
    "first_block_text": "매일 야식 먹는 30대, 이거 하나만 바꾸세요",
    "alpha_emotion": "curiosity",
    "alpha_structure": "problem_solution",
    "alpha_connection": null,
    "has_text_at_0s": true,
    "has_person_at_0s": true,
    "has_product_at_0s": false,
    "shot_type_at_0s": "closeup",
    "text_usage_at_0s": "moderate",
    "blank_start": false,
    "first_frame_edge_diff": 28.5,
    "first_3s_visual_energy_avg": 45.2,
    "overall_visual_energy_avg": 38.1,
    "first_3s_vs_overall_ratio": 1.19,
    "scene_cuts_in_first_3s": 1,
    "hook_to_body_consistency": true
  }
}
```

### 나레이션 없는 영상
```json
{
  "has_narration": false,
  "script_hook_type": null,
  "visual_hook_type": "text_first",
  "facts": {
    "first_sentence_length": null,
    "first_block_end_sec": null,
    "first_block_text": null,
    "alpha_emotion": null,
    "alpha_structure": null,
    "alpha_connection": null,
    "has_text_at_0s": true,
    "has_person_at_0s": false,
    "has_product_at_0s": true,
    "shot_type_at_0s": "wide",
    "text_usage_at_0s": "heavy",
    "blank_start": false,
    "first_frame_edge_diff": 35.0,
    "first_3s_visual_energy_avg": 52.1,
    "overall_visual_energy_avg": 41.3,
    "first_3s_vs_overall_ratio": 1.26,
    "scene_cuts_in_first_3s": 2,
    "hook_to_body_consistency": null
  }
}
```

---

## 4. 문장형 종합평가 (P13 — 팩트 기반 해석)

P13 프롬프트에 hook_facts를 전달하고, **팩트를 근거로 한 문장 평가** 생성:

### P13 프롬프트 (훅 부분)
```
## Hook Analysis

아래 hook_facts를 기반으로 훅을 분석하세요.

hook_facts:
{hook_facts_json}

다음을 반드시 포함:
1. 이 영상의 훅 유형이 왜 효과적인지 (또는 왜 약한지) — 팩트 인용
2. 대본 훅과 영상 훅의 조합이 어떤 시너지/불일치를 만드는지
3. 개선할 수 있는 구체적 포인트 (있다면)

규칙:
- 반드시 facts의 숫자/값을 인용하여 근거 제시
- "좋다/나쁘다" 등급 매기지 말 것
- 이 영상 데이터에서만 발견되는 구체적 사실만 언급
```

### 출력 예시 (나레이션 있음)
```
이 영상은 pain_trigger형 훅으로 '매일 야식 먹는 30대'를 
직접 지목하며 2.3초 만에 핵심에 도달합니다 (22자). 
face_closeup으로 시선을 잡고 텍스트 자막이 동시에 등장해 
시청각 동시 타격이 이루어집니다.
첫 3초 비주얼 에너지가 전체 대비 119%로 시작부터 
시각적 주목도가 높습니다.
curiosity 감정 트리거가 작동하고 있으나, 
첫 문장에 구체적 숫자가 없어 specific_number와 
결합하면 신뢰감을 보강할 수 있습니다.
```

### 출력 예시 (나레이션 없음)
```
나레이션 없이 text_first형 훅을 사용합니다. 
0초부터 heavy 수준의 텍스트 자막이 등장하고 
제품이 즉시 노출됩니다.
첫 3초 내 씬 전환 2회로 빠른 시각 리듬을 만들고, 
비주얼 에너지가 전체 대비 126%로 충분합니다.
다만 인물이 부재하여 감정적 연결이 약할 수 있고, 
텍스트 의존도가 높아 음소거 환경에서만 효과적입니다.
```

---

## 5. 구현 범위

### 수정 파일 (4개)

| 파일 | 변경 내용 |
|------|----------|
| `core/schemas/enums.py` | ScriptHookType(12종), VisualHookType(11종) 추가 |
| `core/pipeline/p10_prompts.py` | 첫 그룹에 script_hook_type 선택 추가 + 경계 판별 가이드 |
| `core/schemas/recipe.py` | HookFacts, HookAnalysis 모델 추가, RecipeJSON에 hook_analysis 필드 |
| `core/pipeline/p12_build.py` | hook_facts 조합 로직 (P10 첫 블록 + P4 첫 3초 + P3 에너지) |

### P13 수정
| 파일 | 변경 내용 |
|------|----------|
| `core/pipeline/p13_evaluate.py` | 프롬프트에 hook_facts 전달 + 문장형 평가 요청 |

### Gemini 추가 호출: 0건
- P10: 기존 호출에 프롬프트 필드 1개 추가
- P12: 코드 로직만 (API 없음)
- P13: 기존 호출에 hook_facts 데이터 추가

### DB migration: 없음
- hook_analysis는 recipe_json 안에 포함 (results.recipe_json)

---

## 6. 데이터 흐름

```
P1(STT) → narration_type 판별
P3(EXTRACT) → edge_diff, color_diff, brightness (프레임별)
P4(CLASSIFY) → has_text, has_person, has_product, shot_type (프레임별)
P10(SCRIPT) → 첫 블록 block_type, alpha, text + ★script_hook_type 추가★
    ↓
P12(BUILD) — hook_facts 조합:
    - script_hook_type ← P10 첫 블록
    - visual_hook_type ← P4 첫 3프레임 룰 기반
    - facts 18항목 ← P1+P3+P4+P10 조합
    ↓
P13(EVALUATE) — 문장형 종합평가:
    - hook_facts를 프롬프트에 전달
    - 팩트 인용한 해석 문장 생성
    ↓
RecipeJSON.hook_analysis에 저장
```

---

## 7. 향후 확장

- **프론트엔드 Hook Zone**: Tab 2 타임라인에서 0~3초 구간 특별 패널
- **2-Layer 에너지 그래프**: visual_energy + content_energy 분리 표시
- **튜닝**: 실제 영상 데이터로 visual_hook_type 룰 기준 조정
- **비교 분석**: 같은 유형의 훅끼리 비교 (content_dna 활용)

---

*작성: 브릿지 | 2026-03-28 23:45 KST*
*참고: 건쌤(@gun_ssam01) 3초 훅 공식, 클로드 분석 의견*
