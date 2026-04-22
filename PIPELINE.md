# WakaLab 분석 파이프라인 V3

> 최종 업데이트: 2026-03-30 (R90 반영)

## 개요

숏폼 마케팅 영상을 입력하면 13단계 파이프라인이 **"왜 잘 되는지 + 어떻게 복제하는지"**를 분석하여 RecipeJSON을 생성한다.

- 입력: MP4 영상 (15~120초)
- 출력: RecipeJSON (3축: 제품·대본·영상 + 훅 분석 + 평가)
- 비용: 건당 ~$0.06
- 소요: ~90~120초

---

## 실행 흐름

```
병렬①: P01(STT) + P02(스캔) + P03(프레임추출)
병렬②: P04(프레임분류) + P_HOOK(훅분석) + P10(대본분할)
병렬③: P07(제품분석) + P_SCENE(씬해석)
순차:   P12(레시피조립) → P13(평가)
```

### 의존 관계

```
P01 ──┬──→ P_HOOK ──→ (hook_end_sec)
      │                     ↓ (optional)
      ├──→ P10 ────────────────────────┐
      │                                │
P02 ──┤                                │
      │                                ↓
P03 ──┴──→ P04 ──┐                   P07 ──┐
                  │                          │
                  ├──→ P_SCENE ──────────────┤
                  │                          │
                  └──────────────────────────┴──→ P12 → P13
```

---

## Phase 상세

### P01_STT — 음성인식
- **모델**: Soniox (stt-async-preview)
- **입력**: 영상에서 추출한 WAV (16kHz mono)
- **출력**: `STTOutput` — segments (문장 단위) + words (word-level timestamp) + 나레이션 유형
- **특이사항**: 4초 초과 segment는 쉼표 위치에서 자동 분할 (word timestamp 활용)

### P02_SCAN — 영상 스캔
- **모델**: Gemini 2.5 Flash Lite
- **입력**: 영상 파일 (Gemini File API 업로드)
- **출력**: `ScanOutput` — 제품 정보 (카테고리/이름/브랜드), 메타 (플랫폼/길이/타겟), 오디오 정보
- **특이사항**: Category 13종 + SubCategory 66종 분류

### P03_EXTRACT — 프레임 추출 + 어텐션
- **모델**: 없음 (OpenCV + PySceneDetect)
- **입력**: 영상 파일
- **출력**: `ExtractOutput` — 프레임별 정량 데이터 (brightness/saturation/edge_diff/color_diff), 씬 경계, 어텐션 커브, 컷 리듬
- **특이사항**: P5(Temporal)를 흡수. Adaptive Local Threshold(30s 윈도우) + 2단 Otsu

### P04_CLASSIFY — 프레임 분류
- **모델**: Gemini 2.5 Flash Lite
- **입력**: 프레임 이미지 (8프레임 배치)
- **출력**: `ClassifyOutput` — 프레임별 shot_type, has_product, has_person, description, text_content, text_position

### P_HOOK — 훅 판단
- **모델**: Gemini 2.5 Flash
- **입력**: P01 STT + P03 프레임 + P04 분류 (선택)
- **출력**: `HookJudgment` — hook_end_sec (최대 3.5초), script_hook_type (9종), visual_hook_type (8종), hook_summary, hook_promise, weakness

### P10_SCRIPT — 대본 블록 분할
- **모델**: Gemini 2.5 Pro (건당 +₩13)
- **입력**: P01 STT segments + words
- **출력**: `ScriptOutput` — blocks (block_type 10종 + alpha 3축), flow_order, alpha_summary
- **특이사항**: word 인덱스 기반 복원 + 70% 커버 완화 + gap-fill 자동 할당

### P07_PRODUCT — 제품 소구 분석
- **모델**: Gemini 2.5 Flash
- **입력**: 영상 + P01 STT + P02 SCAN + P10 SCRIPT
- **출력**: `ProductOutput` — block_analyses (블록별 claims), claim_groups, core_selling_point, purchase_reasons
- **특이사항**: ClaimGroup에 type/theme/core_message/mention_count 포함

### P_SCENE — 씬 맥락 해석
- **모델**: Gemini 2.5 Flash
- **입력**: P03 + P04 + P10 + P02
- **출력**: `SceneAnalysisOutput` — 씬별 description, style, role, transition_intent

### P12_BUILD — 레시피 조립
- **모델**: 없음 (로컬 연산)
- **입력**: 전체 Phase 결과
- **출력**: `RecipeJSON`
- **역할**: P6(씬분할) + P11(병합) 흡수. P3+P4로 씬 생성 → P10 블록 매핑 → P_HOOK/P_SCENE/P07 통합 → hook_facts + position_slot + risk_zones 생성
- **특이사항**: HookFacts 18개 팩트, HOOK_BODY_MAP 룰 기반 일관성 체크

### P13_EVALUATE — 평가 + 코칭
- **모델**: Gemini 2.5 Flash
- **입력**: RecipeJSON
- **출력**: `EvaluationOutput` — summary, strengths, improvements, positioning, block_evaluations, core_persuasion, structure (hook/body/cta), recipe_eval

---

## RecipeJSON 구조 (3축)

```
RecipeJSON
├── identity     ← P02 (제품/영상 정체성)
├── summary      ← P12 (전략 요약)
├── style        ← P12 (스타일 분포)
├── hook_analysis ← P12+P_HOOK (훅 팩트 18개)
├── product      ← P02+P07 (제품 축)
│   ├── block_analyses  ← P07
│   ├── claim_groups    ← P07
│   ├── core_selling_point ← P07
│   └── purchase_reasons   ← P07
├── script       ← P10+P12 (대본 축)
│   ├── blocks[]         ← P10 (block_type + alpha 3축)
│   ├── flow_order       ← P10
│   └── alpha_summary    ← P10
├── visual       ← P03+P04+P12 (영상 축)
│   ├── scenes[]         ← P03+P04+P_SCENE
│   └── rhythm           ← P03
├── risk_zones   ← P12 (어텐션 급감 구간)
├── evaluation   ← P13 (코칭 평가)
├── meta         ← P02 (플랫폼/오디오/인물 정보)
└── pipeline     ← 메타 (버전/시각/토큰 사용량)
```

---

## 모델 사용량

| Phase | 모델 | 호출 수 |
|-------|------|---------|
| P01 | Soniox | 1회 |
| P02 | Flash Lite | 1회 |
| P03 | — | — |
| P04 | Flash Lite | N회 (8프레임/배치) |
| P_HOOK | Flash | 1회 |
| P07 | Flash | 1회 |
| P10 | Pro | 1회 |
| P_SCENE | Flash | 1회 |
| P12 | — | — |
| P13 | Flash | 1회 |
| **합계** | Flash Lite 2+N, Flash 4, Pro 1 | ~$0.058/건 |

---

## 온톨로지 (Tier 1)

- **ScriptHookType** 9종: pain_trigger, belief_break, specific_number, provocative, curiosity_gap, authority_intro, target_callout, story_open, result_first
- **VisualHookType** 8종: face_closeup, text_first, product_reveal, action_start, before_after, scene_change, static_talk, pattern_break
- **ClaimType** 7종: composition, function, experience, trust, value, comparison, emotion
- **ClaimLevel** 5종: category, product, proof, offer, urgency
- **AppealDirection** 10종: advantage, differentiation, risk_removal, authority, specific_result, experience, urgency_trigger, value_deal, spec, social_validation
- **AlphaEmotion** 8종, **AlphaStructure** 6종, **AlphaConnection** 3종
- **BlockType** 10종: hook, benefit, demo, proof, cta, pain_point, social_proof, differentiation, authority, experience

---

## 관련 파일

| 경로 | 설명 |
|------|------|
| `core/orchestrator.py` | 파이프라인 실행 관리 |
| `core/pipeline/p*.py` | 각 Phase 구현 |
| `core/schemas/pipeline.py` | Phase 입출력 스키마 |
| `core/schemas/recipe.py` | RecipeJSON 스키마 |
| `core/schemas/enums.py` | Enum 정의 |
| `core/schemas/evaluation.py` | P13 평가 스키마 |
| `backend/app/worker.py` | 백그라운드 파이프라인 실행 |
| `backend/app/services/normalized.py` | DB 정규화 저장 |
