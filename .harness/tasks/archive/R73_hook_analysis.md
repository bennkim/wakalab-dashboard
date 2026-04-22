# R73: 훅 분석 별도 단계 — 구간 결정 + 대본/영상/변화량 분석

## 목적
훅을 블록 단위가 아닌 시간 구간(2~7초)으로 별도 분석한다.
P12 후, P13 전에 실행. Gemini 1회 호출로 구간 결정 + 내용 분석 동시 수행.

## 설계

### 실행 위치
```
P12(BUILD) → P_HOOK(신규) → P13(EVALUATE)
```

### 입력 데이터 (P12에서 코드로 추출)
```python
hook_context = {
    "stt_segments": 첫 5개 STT segments (text + time_range),
    "attention_curve": 첫 10초 어텐션 포인트,
    "frames": 첫 10초 P4 프레임 데이터 (shot_type, text_overlay, product_visibility),
    "scene_boundaries": 첫 10초 씬 경계 (컷 전환 시점),
    "duration": 영상 전체 길이,
}
```

### Gemini 프롬프트 (1회)
```
이 숏폼 영상의 첫 10초 데이터입니다.

## STT (첫 5개 문장):
[0] 0.2~2.0초: "친정엄마한테 등짝 맞을 뻔했어요."
[1] 2.0~5.5초: "빨래 널어둔 거 보시더니..."
...

## 어텐션 커브 (첫 10초):
0초:0 → 1초:43 → 2초:71 → 3초:63 → ...

## 프레임 데이터 (첫 10초):
0초: closeup, product visible, text="친정엄마한테"
1초: closeup, product visible
...

## 씬 전환:
0초, 1.2초, 3.5초 ...

판단해주세요:
1. hook_end_sec: 훅 구간이 끝나는 시점 (초)
2. hook_type: 어떤 유형의 훅인가 (호기심/충격/공감/질문/가격/FOMO 등)
3. script_hook: 대본이 어떻게 시선을 잡는가
4. visual_hook: 영상이 어떻게 시선을 잡는가
5. energy_hook: 시각 변화/컷 전환이 어떻게 작용하는가
6. hook_strength: strong/moderate/weak
7. hook_to_appeal: 훅이 소구(다음 구간)로 어떻게 연결되는가
```

### 출력 스키마
```python
class HookAnalysis(BaseModel):
    hook_end_sec: float  # 훅 구간 끝 시점
    hook_type: str  # 훅 유형
    script_hook: str  # 대본 훅 분석
    visual_hook: str  # 영상 훅 분석
    energy_hook: str  # 변화량 훅 분석
    hook_strength: str  # strong/moderate/weak
    hook_to_appeal: str  # 훅→소구 연결 분석
    reason: str  # 종합 판단 이유
```

### 구현

#### 1. core/pipeline/p_hook.py (신규)
- _extract_hook_context(recipe, p3_output, p4_output, stt_output): 첫 10초 데이터 추출
- _build_prompt(hook_context): 프롬프트 생성
- run(recipe, p3_output, p4_output, stt_output, api_key): Gemini 호출 → HookAnalysis

#### 2. core/orchestrator.py
- P12 후 P_HOOK 호출 추가
- P_HOOK 결과를 recipe.hook_analysis에 저장
- P13에 전달 (P13은 hook_analysis 참조)

#### 3. core/schemas/recipe.py
- RecipeJSON에 hook_analysis 필드 추가 (또는 기존 필드 타입 변경)

#### 4. core/pipeline/p13_evaluate.py
- hook_analysis 관련 프롬프트 제거 (P_HOOK이 담당)
- P_HOOK 결과를 참조하도록 변경

#### 5. frontend/src/components/Report/HookAnalysisV3.tsx
- 새 HookAnalysis 데이터 표시
- hook_end_sec, script/visual/energy 3요소 표시

## 수용 기준
- [ ] Python 전체 컴파일 통과
- [ ] npm run build 통과
- [ ] 로컬 테스트: hook_end_sec + 3요소 분석 출력
- [ ] 음성 영상 + 무음 영상 모두 동작
- [ ] P13에서 hook_analysis 제거, P_HOOK 결과 참조

## 비고
- P13 전면 재설계는 다음 태스크(R74)에서
- 이번에는 훅 분석만 분리 + P13에서 훅 부분만 제거
