# R80: 훅 분석 구현 — 팩트 수집 + 문장형 평가

## 목적
훅 분석을 정량 팩트 수집(P12) + 문장형 해석(P13)으로 구현한다.
등급(strong/weak) 매기지 않음. Gemini 추가 호출 0건.

## 설계 문서
`docs/HOOK_ANALYSIS_DESIGN.md` 참조 (필수 읽기)

---

## Task 1: Enum 추가 (`core/schemas/enums.py`)

### ScriptHookType (9종)
```python
class ScriptHookType(str, Enum):
    PAIN_TRIGGER = "pain_trigger"
    BELIEF_BREAK = "belief_break"
    SPECIFIC_NUMBER = "specific_number"
    PROVOCATIVE = "provocative"
    CURIOSITY_GAP = "curiosity_gap"
    AUTHORITY_INTRO = "authority_intro"
    TARGET_CALLOUT = "target_callout"
    STORY_OPEN = "story_open"
    RESULT_FIRST = "result_first"
```

### VisualHookType (8종)
```python
class VisualHookType(str, Enum):
    FACE_CLOSEUP = "face_closeup"
    TEXT_FIRST = "text_first"
    PRODUCT_REVEAL = "product_reveal"
    ACTION_START = "action_start"
    BEFORE_AFTER = "before_after"
    SCENE_CHANGE = "scene_change"
    STATIC_TALK = "static_talk"
    PATTERN_BREAK = "pattern_break"
```

### 수용 기준
- [ ] `python -c "from core.schemas.enums import ScriptHookType, VisualHookType"` 통과

---

## Task 2: RecipeJSON 스키마 확장 (`core/schemas/recipe.py`)

### HookFacts 모델
```python
class HookFacts(BaseModel):
    has_narration: bool
    script_hook_type: str | None = None  # ScriptHookType enum value or null
    visual_hook_type: str | None = None  # VisualHookType enum value
    
    # 대본 팩트 (나레이션 있을 때만)
    first_sentence_length: int | None = None
    first_block_end_sec: float | None = None
    first_block_text: str | None = None
    alpha_emotion: str | None = None
    alpha_structure: str | None = None
    alpha_connection: str | None = None
    
    # 영상 팩트
    has_text_at_0s: bool = False
    has_person_at_0s: bool = False
    has_product_at_0s: bool = False
    shot_type_at_0s: str | None = None
    text_usage_at_0s: str | None = None
    blank_start: bool = False
    
    # 에너지 팩트
    first_frame_edge_diff: float = 0.0
    first_3s_visual_energy_avg: float = 0.0
    overall_visual_energy_avg: float = 0.0
    first_3s_vs_overall_ratio: float = 0.0
    scene_cuts_in_first_3s: int = 0
    
    # 훅→본문 일관성
    hook_to_body_consistency: bool | None = None
```

### RecipeJSON에 필드 추가
```python
class RecipeJSON(BaseModel):
    # 기존 필드 유지...
    hook_analysis: HookFacts | None = Field(default=None, description="훅 분석 팩트 (P12)")
```

### 수용 기준
- [ ] `python -c "from core.schemas.recipe import HookFacts"` 통과
- [ ] 기존 RecipeJSON 생성에 영향 없음 (hook_analysis는 Optional)

---

## Task 3: P10 프롬프트 수정 (`core/pipeline/p10_prompts.py`)

### 변경 내용
PROMPT_TEMPLATE의 ## Task 부분에 첫 그룹용 `script_hook_type` 추가:

```
For the FIRST group only, also provide:
- script_hook_type: one of the 9 hook types below (English enum value)

## Script Hook Type Definitions (첫 그룹에만 적용):
- pain_trigger: 결핍/고통 찌르기 ("다이어트 5년 해도 안 빠지는 이유")
- belief_break: 상식 부수기/반전 ("운동 안 해도 살 빠집니다")
- specific_number: 구체적 숫자 제시 ("2주 만에 5kg 빼는 법")
- provocative: 도발/금지어/손실 회피 ("이거 모르면 평생 못 법니다")
- curiosity_gap: 궁금증 유발/방법 예고 ("이거 알면 인생 바뀝니다", "3가지만 알면 됩니다")
- authority_intro: 전문가/자격/실적/직접 선언 ("의사인 제가 직접 써봤습니다")
- target_callout: 명확한 타겟 지목/직접 질문 ("매일 야식 먹는 30대 직장인")
- story_open: 스토리 시작/에피소드 ("어제 친정엄마한테 등짝 맞을 뻔")
- result_first: 결과/변화 먼저 보여줌 ("이렇게 됐습니다")

## Hook Type 판별 기준:
- pain_trigger vs curiosity_gap: 고통 직접 언급 → pain, 고통 없이 궁금증만 → curiosity
- belief_break vs provocative: 상식 반전 → belief, 손실 회피/도발 → provocative
- target_callout vs pain_trigger: 대상 지목이 핵심 → target, 고통이 핵심 → pain
```

### RESPONSE_EXAMPLE 수정
첫 그룹에만 `script_hook_type` 포함:
```json
{
  "groups": [
    {"segments": [0, 1, 2], "summary": "...", "persuasion_role": "...", "technique": "...", "block_type": "social_proof", "alpha": {...}, "script_hook_type": "pain_trigger"},
    {"segments": [3], "summary": "...", "persuasion_role": "...", "technique": "...", "block_type": "authority", "alpha": {...}}
  ]
}
```

### P10 출력 파싱 수정 (`core/pipeline/p10_script.py`)
- ScriptOutput 또는 파싱 로직에서 첫 그룹의 `script_hook_type` 추출
- ScriptOutput 스키마에 `script_hook_type: str | None = None` 필드 추가 (`core/schemas/pipeline.py`)

### 수용 기준
- [ ] P10 프롬프트에 script_hook_type 정의 포함
- [ ] 첫 그룹에서만 script_hook_type 추출
- [ ] 기존 block_type + alpha 분류에 영향 없음

---

## Task 4: P12 Hook 팩트 조합 (`core/pipeline/p12_build.py`)

### 핵심 로직: `_build_hook_facts()` 함수 추가

```python
from core.schemas.recipe import HookFacts

HOOK_BODY_MAP = {
    "pain_trigger": ["benefit", "proof", "demo"],
    "belief_break": ["proof", "demo", "benefit"],
    "specific_number": ["demo", "proof"],
    "provocative": ["benefit", "proof"],
    "curiosity_gap": ["benefit", "demo", "proof"],
    "authority_intro": ["proof", "demo"],
    "target_callout": ["benefit", "pain_trigger"],
    "story_open": ["benefit", "social_proof"],
    "result_first": ["demo", "proof"],
}

def _build_hook_facts(
    p1_output,   # STTOutput (narration_type)
    p3_output,   # ExtractOutput (frames with edge_diff, color_diff)
    p4_output,   # ClassifyOutput (frames with has_text, has_person, shot_type)
    p10_output,  # ScriptOutput (blocks, script_hook_type)
    scene_boundaries: list[float],
) -> HookFacts:
    has_narration = p1_output.narration_type != "none" if p1_output else False
    
    # ── Script 팩트 ──
    script_hook_type = None
    first_sentence_length = None
    first_block_end_sec = None
    first_block_text = None
    alpha_emotion = None
    alpha_structure = None
    alpha_connection = None
    
    blocks = []  # RecipeBlock 리스트 (이미 P12에서 조립된 것)
    if p10_output and p10_output.groups:
        first_group = p10_output.groups[0]
        script_hook_type = getattr(first_group, 'script_hook_type', None)
        # first_block_text, length, time_range 등은 blocks 조립 후 추출
    
    # ── Visual 팩트 (P4 첫 프레임) ──
    first_p4 = p4_output.frames[0] if p4_output and p4_output.frames else None
    has_text_at_0s = first_p4.has_text if first_p4 else False
    has_person_at_0s = first_p4.has_person if first_p4 else False
    has_product_at_0s = first_p4.has_product if first_p4 else False
    shot_type_at_0s = first_p4.shot_type if first_p4 else None
    text_usage_at_0s = first_p4.text_usage if first_p4 else None
    
    # ── Visual Hook Type 판정 (룰 기반) ──
    visual_hook_type = _classify_visual_hook_type(
        first_p4, p3_output, scene_boundaries
    )
    
    # ── 에너지 팩트 (P3) ──
    first_frame_edge_diff = 0.0
    first_3s_energy = 0.0
    overall_energy = 0.0
    
    if p3_output and p3_output.frames:
        all_frames = p3_output.frames
        first_frame_edge_diff = all_frames[0].edge_diff if all_frames else 0.0
        
        first_3 = [f for f in all_frames if f.timestamp <= 3.0]
        all_energies = [f.edge_diff + f.color_diff for f in all_frames]
        first_3_energies = [f.edge_diff + f.color_diff for f in first_3]
        
        overall_energy = sum(all_energies) / len(all_energies) if all_energies else 0.0
        first_3s_energy = sum(first_3_energies) / len(first_3_energies) if first_3_energies else 0.0
    
    ratio = round(first_3s_energy / overall_energy, 2) if overall_energy > 0 else 0.0
    
    # ── 빈 화면 체크 ──
    blank_start = first_frame_edge_diff < 5.0 if p3_output and p3_output.frames else True
    
    # ── 첫 3초 씬 컷 수 ──
    scene_cuts_in_first_3s = len([b for b in scene_boundaries if b <= 3.0])
    
    # ── 훅→본문 일관성 (룰 기반) ──
    hook_to_body_consistency = None
    if script_hook_type and len(blocks) > 1:
        expected = HOOK_BODY_MAP.get(script_hook_type, [])
        remaining_types = [b.block_type for b in blocks[1:]]
        hook_to_body_consistency = any(t in remaining_types for t in expected)
    
    return HookFacts(
        has_narration=has_narration,
        script_hook_type=script_hook_type,
        visual_hook_type=visual_hook_type,
        first_sentence_length=first_sentence_length,
        first_block_end_sec=first_block_end_sec,
        first_block_text=first_block_text,
        alpha_emotion=alpha_emotion,
        alpha_structure=alpha_structure,
        alpha_connection=alpha_connection,
        has_text_at_0s=has_text_at_0s,
        has_person_at_0s=has_person_at_0s,
        has_product_at_0s=has_product_at_0s,
        shot_type_at_0s=shot_type_at_0s,
        text_usage_at_0s=text_usage_at_0s,
        blank_start=blank_start,
        first_frame_edge_diff=round(first_frame_edge_diff, 1),
        first_3s_visual_energy_avg=round(first_3s_energy, 1),
        overall_visual_energy_avg=round(overall_energy, 1),
        first_3s_vs_overall_ratio=ratio,
        scene_cuts_in_first_3s=scene_cuts_in_first_3s,
        hook_to_body_consistency=hook_to_body_consistency,
    )


def _classify_visual_hook_type(first_p4, p3_output, scene_boundaries) -> str:
    """P4 첫 프레임 + P3 에너지로 영상 훅 유형 판정."""
    if not first_p4:
        return "static_talk"
    
    # 씬 전환 빈도 체크
    cuts_in_3s = len([b for b in scene_boundaries if b <= 3.0])
    if cuts_in_3s >= 2:
        return "scene_change"
    
    # 전후 비교 (첫 3초 내 씬 경계 + 대비)
    if cuts_in_3s == 1:
        return "before_after"
    
    # 텍스트 먼저 (인물 없이)
    if first_p4.has_text and not first_p4.has_person:
        return "text_first"
    
    # 제품 바로 등장
    if first_p4.has_product and not first_p4.has_person:
        return "product_reveal"
    
    # 인물 클로즈업
    if first_p4.has_person and first_p4.shot_type == "closeup":
        return "face_closeup"
    
    # 높은 에너지 시작 (action)
    if p3_output and p3_output.frames:
        first_3 = [f for f in p3_output.frames if f.timestamp <= 3.0]
        avg_energy = sum(f.edge_diff for f in first_3) / len(first_3) if first_3 else 0
        if avg_energy > 40:
            return "action_start"
    
    # 색상 급변
    if p3_output and p3_output.frames and p3_output.frames[0].color_diff > 1.0:
        return "pattern_break"
    
    # 인물 있지만 정적
    if first_p4.has_person:
        return "static_talk"
    
    return "static_talk"  # 기본값
```

### run() 함수에 hook_facts 호출 추가
P12 `run()` 함수 마지막, recipe 조립 시:
```python
hook_facts = _build_hook_facts(p1_output, p3_output, p4_output, p10_output, scene_boundaries)
# RecipeBlock 조립 후 first_block 정보 채우기
if recipe.script.blocks:
    fb = recipe.script.blocks[0]
    hook_facts.first_block_text = fb.text
    hook_facts.first_sentence_length = len(fb.text)
    hook_facts.first_block_end_sec = fb.time_range[1] if fb.time_range else None
    hook_facts.alpha_emotion = fb.alpha_emotion
    hook_facts.alpha_structure = fb.alpha_structure
    hook_facts.alpha_connection = fb.alpha_connection
    # hook_to_body_consistency 재계산
    if hook_facts.script_hook_type and len(recipe.script.blocks) > 1:
        expected = HOOK_BODY_MAP.get(hook_facts.script_hook_type, [])
        remaining_types = [b.block_type for b in recipe.script.blocks[1:]]
        hook_facts.hook_to_body_consistency = any(t in remaining_types for t in expected)

recipe.hook_analysis = hook_facts
```

### 수용 기준
- [ ] `_build_hook_facts()` 함수 존재
- [ ] `_classify_visual_hook_type()` 함수 존재
- [ ] recipe.hook_analysis에 HookFacts 저장됨
- [ ] P3/P4/P10 None인 경우 에러 없이 기본값 반환

---

## Task 5: P13 프롬프트에 hook_facts 전달 (`core/pipeline/p13_evaluate.py`)

### `_build_recipe_summary()` 수정
hook_facts를 recipe_summary에 포함:
```python
def _build_recipe_summary(recipe):
    full = recipe.model_dump(mode="json")
    # ... 기존 코드 ...
    
    summary["hook_analysis"] = full.get("hook_analysis")  # HookFacts 전체
    return summary
```

### `_LLM_PROMPT` 수정 — 훅 분석 섹션 추가
기존 `## Hook Analysis Rules (P9 대체)` 부분을 교체:

```
## Hook Analysis
아래 hook_analysis 팩트를 기반으로 훅을 분석하세요.

규칙:
- 반드시 hook_analysis의 숫자/값을 인용하여 근거 제시
- "좋다/나쁘다" 등급 매기지 말 것 — 팩트 기반 문장으로만 서술
- 이 영상 데이터에서만 발견되는 구체적 사실만 언급
- script_hook_type + visual_hook_type 조합이 어떤 시너지/불일치를 만드는지 설명
- 개선 가능한 구체적 포인트가 있다면 제안 (없으면 생략)
- has_narration=false면 대본 관련 분석 생략
```

### EvaluationOutput 수정 (`core/schemas/evaluation.py`)
`hook_analysis` 필드 타입 변경:
```python
class EvaluationOutput(BaseModel):
    # ... 기존 필드 ...
    hook_analysis: dict  # 기존: {strength, reason, ...} → 이제 P13이 자유 형식 문장 반환
    # hook_analysis 구조: {"summary": "문장형 종합평가", "improvements": ["개선안1", ...]}
```

### 수용 기준
- [ ] P13 프롬프트에 hook_analysis 팩트 포함
- [ ] P13 출력에서 hook_analysis가 팩트 인용 문장형
- [ ] 기존 evaluation 필드(strengths, improvements 등)에 영향 없음

---

## 수정 금지 파일
- `core/pipeline/p01_stt.py` — 건드리지 않음
- `core/pipeline/p02_scan.py` — 건드리지 않음
- `core/pipeline/p03_extract.py` — 건드리지 않음
- `core/pipeline/p04_classify.py` — 건드리지 않음
- `core/pipeline/p07_product.py` — 건드리지 않음
- `core/orchestrator.py` — 건드리지 않음
- `frontend/` — 프론트 수정 없음
- `backend/app/` — 백엔드 라우트 수정 없음

## 전체 수용 기준
- [ ] `python -c "from core.schemas.enums import ScriptHookType, VisualHookType"` 통과
- [ ] `python -c "from core.schemas.recipe import HookFacts, RecipeJSON"` 통과
- [ ] 전체 Python 컴파일 통과: `python -m py_compile core/pipeline/p12_build.py`
- [ ] P10 프롬프트에 script_hook_type 정의 포함
- [ ] P12에서 hook_facts 생성, recipe.hook_analysis에 저장
- [ ] P13에서 hook_facts 기반 문장형 평가 생성
- [ ] 기존 파이프라인 동작 변화 없음 (hook_analysis는 추가 필드)
- [ ] git commit (배포 안 함)

## 예상 공수
- Task 1 (enum): 10분
- Task 2 (schema): 15분
- Task 3 (P10 프롬프트): 20분
- Task 4 (P12 로직): 40분
- Task 5 (P13 프롬프트): 20분
- **총: 1.5~2시간**
