# R71: 프론트엔드 재설계 — 블록 중심 타임라인 + 소구 통합

## 목적
파이프라인 재설계(R67~R70)에 맞춰 프론트엔드를 변경한다.
Legacy 호환 불필요 — 새 schema 3.0 전용.

## 설계

### 타임라인 변경
- 어텐션 커브: 한 줄 유지 + **블록 경계 세로선** 표시
- 컬러바: 블록별 summary 표시 (기존 benefit/demo 라벨 제거)
- 소구 태그: 별도 레이어 → 블록 안에 통합
- 씬 썸네일: 유지 (블록과 겹치게 표시)
- 클릭 상세: 대본 분석 + 영상 강조 + 소구 + 코칭 통합 뷰

### 탭 구조 변경
```
현재: Recipe | Timeline | Diagnosis | Detail
변경: 요약 | 타임라인 | 소구분석 | 코칭
```

### 삭제 컴포넌트
- HookAnalysisCard.tsx, HookFormulaCard.tsx (hook 블록 타입 삭제)
- ChecklistSection.tsx (P9 체크리스트 삭제)
- EngagementSection.tsx, EngagementTriggersCard.tsx (P9 삭제)
- SceneCards.tsx, SceneAnalysisCard.tsx, SceneVisualCard.tsx (씬 카드 불필요)
- StyleDistributionBar.tsx (P8 삭제)
- AttentionCurveSection.tsx (UnifiedTimeline에 통합)
- AlphaAnalysisCard.tsx (alpha 삭제)
- CoreFormulaCard.tsx
- PersuasionFlowCard.tsx (flow_order 삭제)

### 수정 컴포넌트
- UnifiedTimeline.tsx — 블록 경계 표시, claims 통합
- TimelineDetail.tsx — 대본+영상+소구 통합 뷰
- BlockCards.tsx — 새 구조 (summary, persuasion_role, technique)
- VideoSummaryCard.tsx — 새 recipe 구조
- CoachingCard.tsx — P13 새 출력 (블록별 세부 평가)
- ProductSection.tsx — 블록 통합 소구 + 별도 소구 메뉴
- TabRecipe.tsx, TabTimeline.tsx, TabDiagnosis.tsx, TabDetail.tsx — 새 탭 구조

### 새 타임라인 상세 뷰 (TimelineDetail 클릭 시)
```
블록1 [0.2~10.6초] "에피소드로 제품 효과 간접 증명"
├── 대본: "친정엄마한테 등짝 맞을 뻔했어요..."
├── 영상 강조: 깨끗한 흰 빨래 클로즈업
├── 관계: 대본은 에피소드, 영상은 결과 미리 보여줌
├── 소구: 간접 체험, 전후 비교 암시
├── 기법: 스토리텔링, 과장법
└── 코칭: "시각적 전후 비교를 더 명확히 하면 좋겠습니다"
```

## 파일 목록

| 파일 | 작업 |
|------|------|
| 삭제 대상 ~10개 | 삭제 |
| UnifiedTimeline.tsx | 수정 (블록 경계) |
| TimelineDetail.tsx | 수정 (통합 뷰) |
| BlockCards.tsx | 수정 (새 구조) |
| CoachingCard.tsx | 수정 (블록별 평가) |
| ProductSection.tsx | 수정 (소구 통합) |
| Tab*.tsx | 수정 (탭 구조) |
| ReportPage.tsx | 수정 (새 탭) |
| recipe-utils.ts | 수정 (BLOCK_LABELS 등 삭제) |
| types/recipe.ts | 수정 (새 타입) |

## 수용 기준
- [ ] `npm run build` 통과
- [ ] 삭제된 컴포넌트 import 없음
- [ ] 새 탭 구조 (요약/타임라인/소구분석/코칭)
- [ ] 타임라인에 블록 경계 표시
- [ ] 블록 클릭 시 통합 상세 뷰
