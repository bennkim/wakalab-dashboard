# WakaLab Pipeline V3 계획 (2026-03-29)

## 파이프라인 구조

```
병렬①: P1(STT) + P2(SCAN) + P3(EXTRACT)
병렬②: P4(CLASSIFY) + P_HOOK(훅 판단)     ← P1+P3 후
순차:   P10(SCRIPT) ← P_HOOK.hook_end_sec  ← P1 + P_HOOK 후
병렬③: P7(PRODUCT) + P_SCENE(씬 해석)     ← P10+P4 후
순차:   P12(BUILD) → P13(EVALUATE)
```

## Phase별 상세

| Phase | 모델 | 입력 | 출력 | 호출 |
|-------|------|------|------|------|
| P1 STT | Soniox | 영상 오디오 | word-level timestamps + segments | 1회 |
| P2 SCAN | Flash-Lite | 영상 전체 | 제품/메타/오디오 식별 | 1회 |
| P3 EXTRACT | 없음 | 영상 | 프레임 + 정량 + 씬 경계 | 0 |
| **P_HOOK** | **Flash** | P1 STT + P3 에너지 + P4 첫 10초 | hook_end_sec, hook_type, 해석 | **1회 (신규)** |
| P4 CLASSIFY | Flash-Lite | P3 frames | shot_type, has_product, has_person, description, text_content, text_position | N회 |
| P10 SCRIPT | Flash | P1 words + **P_HOOK.hook_end_sec** | 블록 그루핑 (훅 경계 반영) | 1회 |
| P7 PRODUCT | Flash | P10 + P2 + 영상 | 소구 분석 | 1회 |
| **P_SCENE** | **Flash** | P4 descriptions + P10 블록 + P2 맥락 | 씬 style/role/description/transition_intent | **1회 (신규)** |
| P12 BUILD | 없음 | 전체 | RecipeJSON 조합 + hook_facts | 0 |
| P13 EVALUATE | Flash | RecipeJSON | 코칭 (훅 코칭은 P_HOOK 결과 활용) | 1회 |

## 비용
- Flash-Lite: 2회 + N회(P4)
- Flash: 5회 (P_HOOK, P10, P7, P_SCENE, P13)
- 건당 예상: ~$0.058

---

## 구현 순서

### Round 1: P4 재설계 (R82)
- ClassifyFrame 스키마: description + text_content + text_position
- color_tone, text_usage, has_text 삭제
- 프롬프트 변경 + 참조 코드 수정
- **명세서 작성 완료** → 포지 투입 가능

### Round 2: P1 word-level + P10 word 기반 전환 (R83)
- P1: STTOutput에 words 보존
- P10: segment 기반 → word 기반 프롬프트
- P10: hook_end_sec 힌트 반영 (P_HOOK 연동)

### Round 3: P_HOOK 신규 Phase (R84)
- 입력: P1 STT 첫 10초 + P3 에너지 첫 10초 + P4 첫 10초
- 출력: hook_end_sec, script_hook_type, visual_hook_type, hook_summary, hook_promise, weakness
- orchestrator에 Phase 추가 + 병렬② 구성

### Round 4: P_SCENE 신규 Phase (R85)
- 입력: P4 frame descriptions 씬 단위 집계 + P10 블록 + P2 scan
- 출력: 씬별 style, role, description, transition_intent
- orchestrator에 Phase 추가 + 병렬③ 구성

### Round 5: P12/P13 조정 (R86)
- P12: P_HOOK + P_SCENE 결과 통합, hook_facts 개선
- P13: 훅 코칭 축소 (P_HOOK이 담당), 전체 코칭에 집중
- RecipeJSON 스키마 최종 확정

### Round 6: 프론트엔드 (R81-B~D)
- R81-B: 진단 탭 (4축 + hook_analysis)
- R81-C: 타임라인 Hook Zone + risk_zones 오버레이
- R81-D: 코칭 탭 보강

---

## P_HOOK 설계

### 입력 데이터
```python
hook_input = {
    "stt_first_10s": [  # P1 word-level
        {"word": "드디어,", "start": 0.3, "end": 1.0},
        {"word": "올해 첫 추락!", "start": 1.0, "end": 1.3},
        ...
    ],
    "energy_first_10s": [  # P3
        {"t": 0, "edge_diff": 0, "color_diff": 0},
        {"t": 1, "edge_diff": 28.5, "color_diff": 0.8},
        ...
    ],
    "frames_first_10s": [  # P4
        {"t": 0, "shot_type": "medium", "description": "참외 박스 클로즈업", "text_content": "올해 첫 추락!", "text_position": "center"},
        ...
    ],
    "product": "참외",  # P2
    "category": "food",
}
```

### 프롬프트
```
이 숏폼 영상의 첫 10초 데이터입니다.

## STT (word-level):
{stt}

## 프레임별 분석:
{frames}

## 에너지 (변화량):
{energy}

## 제품: {product} ({category})

판단해주세요:
1. hook_end_sec: 훅 구간이 끝나는 시점 (초) — 시청자가 "이 영상 볼만하다"고 판단하는 지점
2. script_hook_type: 대본 훅 유형 (9종 중 택1, 나레이션 없으면 null)
3. visual_hook_type: 영상 훅 유형 (8종 중 택1)
4. hook_summary: 이 훅이 어떻게 작동하는가 — 대본 × 영상 × 에너지 교차 분석 (2~3문장)
5. hook_promise: 훅이 시청자에게 한 약속 (1문장)
6. weakness: 훅의 약한 부분 (없으면 null)
```

### 출력 스키마
```python
class HookJudgment(BaseModel):
    hook_end_sec: float
    script_hook_type: str | None  # ScriptHookType enum or null
    visual_hook_type: str         # VisualHookType enum
    hook_summary: str
    hook_promise: str
    weakness: str | None
```

---

## P_SCENE 설계

### 입력 데이터
```python
scene_input = {
    "scenes": [
        {
            "scene_id": 0,
            "time_range": [0, 1.12],
            "frame_descriptions": ["참외 박스 클로즈업, 텍스트 '올해 첫 추락!'"],
            "frame_text_contents": ["올해 첫 추락!"],
            "production": {"shot_type": "medium", "has_product": true, "has_person": false},
        },
        ...
    ],
    "blocks": [  # P10 블록 (해당 시간의 대본 맥락)
        {"time_range": [0.3, 3.3], "block_type": "benefit", "summary": "당도 크기 강조"},
        ...
    ],
    "product": "성주군 겨울 참외",
    "category": "food",
}
```

### 프롬프트
```
이 숏폼 영상의 씬별 데이터입니다.

## 씬 목록:
{scenes}

## 대본 블록 (시간 매칭 참고):
{blocks}

## 제품: {product} ({category})

각 씬에 대해:
1. description: 이 씬이 시청자에게 전달하려는 것 (1문장, 한국어)
2. style: talking_head / product_demo / text_overlay / lifestyle / comparison / unboxing / b_roll
3. role: hook / proof / demo / emotional_appeal / social_proof / cta / transition
4. transition_intent: 이전 씬에서 이 씬으로 왜 전환했는가 (첫 씬은 "영상 시작")
```

### 출력 스키마
```python
class SceneAnalysis(BaseModel):
    scene_id: int
    description: str
    style: str
    role: str
    transition_intent: str
```

---

## P4 재설계 (R82)

### 새 프레임 스키마 (6필드)
```python
class ClassifyFrame(BaseModel):
    timestamp: float
    shot_type: str          # closeup / medium / wide / overhead / pov
    has_product: bool
    has_person: bool
    description: str        # 객관적 사실 1문장 (한국어)
    text_content: str | None  # 자막 텍스트 추출 (없으면 null)
    text_position: str | None # top / center / bottom / full / none
```

### 삭제 필드
- color_tone → 안 씀
- text_usage → text_content로 대체
- has_text → text_content is not None으로 대체

---

*작성: 브릿지 | 2026-03-29 01:15 KST*
*승인: 주인님 (2026-03-29)*
