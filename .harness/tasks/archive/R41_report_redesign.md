# R41: 리포트 재설계 (옵션 B — 레시피/타임라인/진단/상세)

> 상태: 진행 중
> 승인: 2026-03-15 주인님 승인

## 목표
리포트 4탭을 **레시피/타임라인/진단/상세 데이터**로 재편.
서사 중심 "레시피" 탭이 첫 인상, 상세 데이터탭이 전체 데이터 열람.

## 상세 명세서
→ `.harness/tasks/R41_IMPL_SPEC.md` 참조

## 명세서 보완 사항 (구현 시 반드시 반영)

### 1. 다국어 (i18n)
- 모든 새 UI 텍스트에 `t()` 적용 (ko/en/ja)
- 섹션 제목, 라벨, 빈 상태 메시지 전부 i18n 키 추가
- α기법(화법) 라벨: recipe-utils.ts에 이미 ALPHA_*_LABELS_I18N 있음 → 활용
- i18n 키 네이밍: `report.recipe.*`, `report.diagnosis.*`, `report.detail.*`
- 현재 `reportPage.summary/timeline/coaching/structure` → `reportPage.recipe/timeline/diagnosis/detail`로 변경

### 2. 라벨 통일
- "사회적증거" → "후기/반응" (프론트 BLOCK_LABELS_I18N에 이미 적용됨)
- 명세서 예시의 "사회적증거" 텍스트는 무시하고 recipe-utils.ts의 i18n 라벨 사용
- `BLOCK_TYPE_I18N`의 `social_proof` ko: "사회적증거" → "후기/반응"으로 수정

### 3. other 블록
- 이미 구현됨 (R40). 레시피탭 구조 흐름에서도 정상 표시되도록 확인
- `other_reason` 타임라인 툴팁 표시 이미 완료

### 4. DemoReportPage
- **이번에 터치 안 함**. Report_v1 참조하는 기존 코드 유지

### 5. recipe-utils.ts 활용
- 블록/스타일/소구/훅/α기법 라벨 → 이미 i18n 완비 (getBlockLabel, getStyleLabel, getClaimTypeInfo 등)
- 신규 컴포넌트에서 하드코딩 하지 말고 반드시 이 함수들 사용
- `useTranslation()`의 `i18n.language` 값을 lang 인자로 전달

### 6. 데이터 접근 패턴
- recipe의 trigger 데이터 구조: `TriggerItem = { time: number, trigger: string }`
- hook_scan: `HookScan = { first_3s: HookElement, first_8s: HookElement, hook_type: string, summary: string }`
- 타입은 `types/recipe.ts`에 이미 정의됨

## Phase 분할

### Phase 1+2: 뼈대 + 레시피탭 (첫 위임)
1. 탭 네비게이션 변경 (레시피/타임라인/진단/상세)
2. i18n 키 추가 (탭 이름 + 레시피탭 섹션 제목)
3. TabRecipe.tsx 신규 생성 (❶~❻ 섹션)
4. CoreFormulaCard.tsx 신규 (❷ 핵심 공식)
5. StyleDistributionBar.tsx 신규 (❸ 스타일 분포)
6. 기존 컴포넌트 재배치 (구조 흐름, 소구, 메트릭)
7. HookFormulaCard.tsx 신규 (❺ 훅 공식 — HookAnalysisCard 간략 버전)
8. `npm run build` 에러 0 확인

### Phase 3: 진단탭
9. TabDiagnosis.tsx 신규 생성
10. ChecklistSection.tsx 신규 (❶ 체크리스트)
11. 기존 코칭 컴포넌트 이동 + 순서 변경
12. i18n 키 추가

### Phase 4: 상세 데이터탭
13. TabDetail.tsx 신규 (Accordion 8섹션)
14. ClaimGroupsView.tsx 신규 (섹션3)
15. AlphaAnalysisCard.tsx 신규 (섹션4)
16. EditingRhythmCard.tsx 신규 (섹션5)
17. EngagementTriggersCard.tsx 신규 (섹션6)
18. MetaInfoCard.tsx 신규 (섹션7)
19. SceneVisualCard.tsx 신규 (섹션8)
20. i18n 키 추가

### Phase 5: 타임라인 보강 + 정리
21. scene_evaluations 한 줄 평가 추가
22. alpha 화법 태그 추가
23. visual_forms 시각 표현 추가
24. 기존 TabSummary/TabCoaching/TabStructure 제거
25. 반응형(모바일) 확인
26. `npm run build` 최종 확인

## 완료 기준
- [ ] 4탭 전환 완료 (레시피/타임라인/진단/상세)
- [ ] 신규 컴포넌트 9개 구현
- [ ] i18n ko/en/ja 전체 적용
- [ ] null/빈 데이터 → 섹션 숨김
- [ ] `npm run build` 에러 0
- [ ] 기존 기능 정상 (타임라인, 영상 재생, 비교/가이드 링크)
