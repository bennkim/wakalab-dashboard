# R85: P_SCENE 신규 Phase — 씬 맥락 해석

## 목적
P4 frame descriptions를 씬 단위로 집계하고, LLM이 맥락을 해석하여 씬별 style/role/description/transition_intent를 생성한다.

---

## Task 1: SceneAnalysis 스키마 (`core/schemas/pipeline.py`)

```python
class SceneAnalysis(BaseModel):
    scene_id: int
    description: str = Field(description="이 씬이 시청자에게 전달하려는 것 (1문장)")
    style: str = Field(description="연출 스타일")
    role: str = Field(description="설득 구조에서의 역할")
    transition_intent: str = Field(default="", description="이전 씬에서 전환 이유")

class SceneAnalysisOutput(BaseModel):
    scenes: list[SceneAnalysis] = Field(default_factory=list)
```

---

## Task 2: P_SCENE 구현 (`core/pipeline/p_scene.py` — 신규)

### 입력 데이터 조합
```python
def _build_scene_input(
    p3_output: ExtractOutput,
    p4_output: ClassifyOutput,
    p10_output: ScriptOutput | None,
    p2_output: ScanOutput | None,
) -> list[dict]:
    """OpenCV 씬별로 P4 frame descriptions 집계."""
    scenes = []
    boundaries = p3_output.scene_boundaries  # [0, 1.12, 2.6, ...]
    
    for i in range(len(boundaries)):
        start = boundaries[i]
        end = boundaries[i + 1] if i + 1 < len(boundaries) else p3_output.frames[-1].timestamp + 1
        
        # 이 씬 구간의 P4 프레임들
        scene_frames = [f for f in p4_output.frames if start <= f.timestamp < end]
        
        frame_descriptions = [f.description for f in scene_frames if f.description]
        text_contents = [f.text_content for f in scene_frames if f.text_content]
        shot_types = [f.shot_type for f in scene_frames]
        has_product = any(f.has_product for f in scene_frames)
        has_person = any(f.has_person for f in scene_frames)
        
        scenes.append({
            "scene_id": i,
            "time_range": [round(start, 1), round(end, 1)],
            "frame_descriptions": frame_descriptions,
            "text_contents": text_contents,
            "dominant_shot": max(set(shot_types), key=shot_types.count) if shot_types else "unknown",
            "has_product": has_product,
            "has_person": has_person,
        })
    
    return scenes
```

### 프롬프트
```python
MODEL = "gemini-2.5-flash"

PROMPT = """이 숏폼 영상의 씬별 분석 데이터입니다.

## 씬 목록:
{scenes}

## 대본 블록 (시간 매칭 참고):
{blocks}

## 제품: {product} ({category})

각 씬에 대해 판단해주세요:

1. description: 이 씬이 시청자에게 전달하려는 것 (1문장, 한국어)
   - 프레임 descriptions를 종합하여 맥락 해석
   - "뭐가 보이는가"가 아니라 "왜 보여주는가"

2. style: 연출 스타일 (하나만 선택)
   - talking_head / product_demo / text_overlay / lifestyle
   - comparison / unboxing / b_roll / testimonial

3. role: 이 씬의 설득 구조 역할 (하나만 선택)
   - hook / proof / demo / emotional_appeal / social_proof
   - cta / transition / context_setting / problem_show

4. transition_intent: 이전 씬에서 이 씬으로 왜 전환했는가 (1문장)
   - 첫 씬은 "영상 시작"

JSON 배열로 응답:"""
```

### fallback (Gemini 실패 시)
```python
def _fallback_scenes(scene_input: list[dict]) -> list[SceneAnalysis]:
    """P4 데이터 기반 룰 기반 생성."""
    result = []
    for s in scene_input:
        # 룰 기반 style
        if s["has_person"] and s["dominant_shot"] == "closeup":
            style = "talking_head"
        elif s["has_product"] and not s["has_person"]:
            style = "product_demo"
        elif s["text_contents"]:
            style = "text_overlay"
        else:
            style = "b_roll"
        
        desc = "; ".join(s["frame_descriptions"][:2]) if s["frame_descriptions"] else ""
        
        result.append(SceneAnalysis(
            scene_id=s["scene_id"],
            description=desc,
            style=style,
            role="",
            transition_intent="",
        ))
    return result
```

---

## Task 3: orchestrator 수정 (`core/orchestrator.py`)

### 병렬③: P7 + P_SCENE 동시 실행

```python
from core.pipeline import p_scene

# ── 병렬③: P7 + P_SCENE ──
p7_result, p_scene_result = await asyncio.gather(
    _run_phase("P7_PRODUCT", p07_product.run(...), ...),
    _run_phase("P_SCENE", p_scene.run(
        p3_output=p3_result,
        p4_output=p4_result,
        p10_output=p10_result,
        p2_output=p2_result,
        api_key=config.gemini_api_key,
    ), ...),
)
```

### P12에 P_SCENE 결과 전달
```python
recipe = await _run_phase("P12_BUILD", p12_build.run(
    ...,
    p_scene_output=p_scene_result,  # 추가
))
```

---

## 수정 금지
- `core/pipeline/p01_stt.py`, `p02_scan.py`, `p03_extract.py`
- `core/pipeline/p04_classify.py`, `p07_product.py`
- `core/pipeline/p10_script.py`, `p13_evaluate.py`
- `frontend/`, `backend/app/`

## 수용 기준
- [ ] `core/pipeline/p_scene.py` 파일 생성
- [ ] SceneAnalysis, SceneAnalysisOutput 스키마 정의
- [ ] P_SCENE이 P4 descriptions + P10 블록 + P2 맥락으로 씬 해석
- [ ] Gemini 실패 시 P4 룰 기반 fallback 작동
- [ ] orchestrator에서 P7 + P_SCENE 병렬 실행
- [ ] 전체 Python 컴파일 통과
- [ ] git commit

## 예상 공수: 1.5~2시간
