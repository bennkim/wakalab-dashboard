# R87: P12 통합 — position_slot + hook_zone + risk_zones 정량 + 조회수 저장

## 목적
P12 BUILD에서 온톨로지 필드 할당 + 정량 risk_zones 계산 + P_HOOK/P_SCENE 결과 통합.
정규화 테이블 저장 시 온톨로지 필드 포함.

---

## Task 1: P12 run() 시그니처 확장

```python
async def run(
    p3_output, p4_output, p1_output, p2_output, p7_output, p10_output,
    p_hook_output=None,    # HookJudgment — 신규
    p_scene_output=None,   # SceneAnalysisOutput — 신규
    output_language="ko",
) -> RecipeJSON:
```

---

## Task 2: position_slot 할당

```python
def _assign_position_slot(block_index, total_blocks, time_range, video_duration, hook_end_sec=None):
    start = time_range[0]
    if hook_end_sec and start < hook_end_sec and block_index == 0:
        return "hook"
    relative_pos = start / video_duration if video_duration > 0 else 0
    if relative_pos < 0.25:
        return "early"
    elif relative_pos < 0.50:
        return "middle"
    elif relative_pos < 0.75:
        return "late"
    else:
        return "close"
```

RecipeBlock에 position_slot 필드 추가 (`core/schemas/recipe.py`):
```python
class RecipeBlock(BaseModel):
    ...
    position_slot: str | None = None  # hook/early/middle/late/close
```

---

## Task 3: hook_zone 마킹

```python
hook_end = p_hook_output.hook_end_sec if p_hook_output else 3.0
for block in recipe.script.blocks:
    if block.time_range[0] < hook_end:
        block.hook_zone = True  # RecipeBlock에 필드 추가 필요
```

RecipeBlock에 hook_zone 필드 추가:
```python
class RecipeBlock(BaseModel):
    ...
    hook_zone: bool = False
```

---

## Task 4: 정량 risk_zones 계산

어텐션 커브에서 점수 급감 구간 감지:

```python
def _compute_risk_zones(attention_curve, blocks):
    """어텐션 점수가 직전 대비 30%+ 하락하는 구간."""
    risk_zones = []
    points = attention_curve.points
    
    for i in range(1, len(points)):
        prev = points[i-1].score
        curr = points[i].score
        if prev > 0 and (prev - curr) / prev > 0.3 and prev > 20:
            # 이 시점이 속한 블록 찾기
            t = points[i].t
            matched_block = None
            for b in blocks:
                if b.time_range[0] <= t <= b.time_range[1]:
                    matched_block = b.block_type
                    break
            risk_zones.append({
                "time_range": [points[i-1].t, points[i].t],
                "drop_from": prev,
                "drop_to": curr,
                "drop_pct": round((prev - curr) / prev * 100),
                "block_type": matched_block,
            })
    return risk_zones
```

RecipeJSON에 risk_zones 필드 추가:
```python
class RecipeJSON(BaseModel):
    ...
    risk_zones: list[dict] = Field(default_factory=list)
```

---

## Task 5: P_HOOK 결과 통합

```python
if p_hook_output:
    recipe.hook_analysis = HookFacts(
        has_narration=...,
        script_hook_type=p_hook_output.script_hook_type,
        visual_hook_type=p_hook_output.visual_hook_type,
        hook_end_sec=p_hook_output.hook_end_sec,
        hook_summary=p_hook_output.hook_summary,
        hook_promise=p_hook_output.hook_promise,
        weakness=p_hook_output.weakness,
        # 기존 팩트 필드도 유지
        ...
    )
```

HookFacts에 P_HOOK 필드 추가 (`core/schemas/recipe.py`):
```python
class HookFacts(BaseModel):
    ...
    hook_end_sec: float | None = None   # P_HOOK에서
    hook_summary: str = ""              # P_HOOK에서
    hook_promise: str = ""              # P_HOOK에서
    weakness: str | None = None         # P_HOOK에서
```

---

## Task 6: P_SCENE 결과 통합

```python
if p_scene_output:
    for scene_analysis in p_scene_output.scenes:
        for scene in recipe.scenes:
            if scene.scene_id == scene_analysis.scene_id:
                scene.style = scene_analysis.style
                scene.role = scene_analysis.role
                scene.description = scene_analysis.description
                break
```

---

## Task 7: 정규화 테이블 저장 확장 (`backend/app/services/normalized.py`)

### analysis_blocks INSERT에 추가
```python
block_rows.append({
    ...
    "position_slot": block.position_slot,
    "hook_zone": block.hook_zone,
})
```

### analysis_claims INSERT에 추가
```python
claim_rows.append({
    ...
    "claim_level": c.get("level"),
    "appeal_direction": c.get("appeal_direction"),
})
```

### analysis_summary INSERT에 추가
```python
summary_row.update({
    "hook_script_type": recipe.hook_analysis.script_hook_type if recipe.hook_analysis else None,
    "hook_visual_type": recipe.hook_analysis.visual_hook_type if recipe.hook_analysis else None,
    "flow_order_array": recipe.script.flow_order,
    "avg_attention": recipe.visual.rhythm.attention_curve.avg if recipe.visual.rhythm else None,
    "cut_rhythm_enum": recipe.visual.rhythm.cut_rhythm if recipe.visual.rhythm else None,
    "total_cuts": recipe.visual.rhythm.total_cuts if recipe.visual.rhythm else None,
    "avg_cut_duration": recipe.visual.rhythm.avg_cut_duration if recipe.visual.rhythm else None,
    "product_category_enum": recipe.identity.category,
    "product_subcategory_enum": recipe.identity.sub_category,
})
```

---

## 수정 금지
- `core/pipeline/p01_stt.py`, `p02_scan.py`, `p03_extract.py`
- `core/pipeline/p04_classify.py`, `p07_product.py`
- `core/pipeline/p10_script.py`, `p_hook.py`, `p_scene.py`
- `core/pipeline/p13_evaluate.py`
- `frontend/`

## 수용 기준
- [ ] position_slot 할당 로직 구현
- [ ] hook_zone 마킹 구현
- [ ] 정량 risk_zones 계산 구현
- [ ] P_HOOK + P_SCENE 결과 RecipeJSON에 통합
- [ ] 정규화 테이블에 온톨로지 필드 저장
- [ ] RecipeBlock에 position_slot, hook_zone 필드 추가
- [ ] HookFacts에 hook_end_sec, hook_summary 등 추가
- [ ] 전체 Python 컴파일 통과
- [ ] git commit

## 예상 공수: 2~3시간
