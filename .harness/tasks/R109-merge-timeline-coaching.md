# R109: 타임라인 + 코칭 탭 합치기 → "분석" 탭

## 목표
현재 4탭(공식/타임라인/코칭/리포트) → 3탭(공식/분석/리포트)으로 통합.
타임라인(영상 구조 시각화)과 코칭(P13 평가) 컨텐츠를 하나의 "분석" 탭에 합친다.

## 현재 구조

### 타임라인 탭 (TabTimeline.tsx)
1. UnifiedTimeline (에너지 곡선 + 블록 배치 시각화)
2. BlockCards (블록별 상세 카드 — 현재 coaching 데이터 포함)
3. EditingRhythmCard (편집 리듬)

### 코칭 탭 (TabCoaching.tsx)
1. 종합 진단 (summary + core_persuasion)
2. 블록별 맥락 코칭 (block_coachings → verdict + assessment + suggestion)
3. 잘한 점 (strengths)
4. 개선 포인트 (improvements)
5. 제작가이드 버튼

## 변경 후 구조: "분석" 탭 (TabAnalysis.tsx)

순서:
```
1. 종합 진단 (summary) — 코칭에서 가져옴
2. UnifiedTimeline — 타임라인에서 가져옴
3. BlockCards — 타임라인에서 가져옴 (coaching 데이터 유지)
4. 잘한 점 (strengths) — 코칭에서 가져옴
5. 개선 포인트 (improvements) — 코칭에서 가져옴
6. EditingRhythmCard — 타임라인에서 가져옴
7. 제작가이드 버튼 — 코칭에서 가져옴
```

핵심: BlockCards에 이미 P13 coaching(assessment/suggestion/verdict)이 통합되어 있으므로(R106),
코칭 탭의 "블록별 맥락 코칭" 섹션은 별도로 안 넣어도 됨.
종합 진단, 잘한 점, 개선 포인트, 제작가이드 버튼만 추가하면 됨.

## 파일별 수정

### 1. 새 파일: `frontend/src/components/Report/tabs/TabAnalysis.tsx`
- TabTimeline + TabCoaching의 내용을 합침
- Props: `{ data: RecipeJSON; seekTo: (sec: number) => void; thumbnails: Record<string, string> }`
- TabTimeline의 state 로직(activeBlockIndex, highlightRange, handleTimelineSceneClick, handleBlockTimeClick) 그대로 가져옴
- TabCoaching의 종합진단/잘한점/개선점/제작가이드 버튼 JSX 가져옴
- core_persuasion은 공식 탭(R107)에서 이미 보여주므로 종합진단에서 제외

### 2. 수정: `frontend/src/pages/ReportPage.tsx`
- import: TabTimeline, TabCoaching 제거 → TabAnalysis 추가
- TABS 배열:
  ```ts
  // 변경 전
  { key: 'formula', label: t('tab.formula') },
  { key: 'timeline', label: t('tab.timeline') },
  { key: 'coaching', label: t('tab.coaching') },
  { key: 'report', label: t('tab.report') },
  
  // 변경 후
  { key: 'formula', label: t('tab.formula') },
  { key: 'analysis', label: t('tab.analysis') },
  { key: 'report', label: t('tab.report') },
  ```
- Tab content 렌더링:
  ```tsx
  // 변경 전
  {activeTab === 'timeline' && <TabTimeline ... />}
  {activeTab === 'coaching' && <TabCoaching ... />}
  
  // 변경 후
  {activeTab === 'analysis' && <TabAnalysis data={recipe} seekTo={seekTo} thumbnails={thumbnails} />}
  ```
- onSwitchToTimeline → onSwitchToAnalysis (TabFormula에서 호출):
  `() => setActiveTab('analysis')`
- 기본 탭: 'formula' 유지

### 3. 수정: `frontend/src/components/Report/tabs/TabFormula.tsx`
- onSwitchToTimeline prop명 변경 없어도 됨 (내부 호출만 analysis로 라우팅하면 됨)
- ReportPage에서 이미 `() => setActiveTab('analysis')`로 넘기므로 변경 불필요

### 4. i18n (ko.json, en.json, ja.json)
- `tab.analysis` 키 추가:
  - ko: "분석"
  - en: "Analysis"
  - ja: "分析"
- `tab.timeline`, `tab.coaching`은 삭제하지 말 것 (다른 곳에서 사용 가능)

### 5. 삭제하지 않는 파일들
- TabTimeline.tsx — 삭제하지 말 것 (TabAnalysis에서 import 가능)
- TabCoaching.tsx — 삭제하지 말 것 (fallback용)
- 단, ReportPage에서 더 이상 직접 사용하지 않음

## 완료 기준
- [ ] "분석" 탭에서 종합진단 + 타임라인 + 블록카드 + 잘한점 + 개선점 + 편집리듬 + 제작가이드 버튼이 모두 표시됨
- [ ] 4탭 → 3탭 (공식/분석/리포트)
- [ ] 공식 탭의 "타임라인에서 보기" 클릭 시 분석 탭으로 전환
- [ ] pnpm build 성공
- [ ] 기존 분석 결과(coaching 없는 것)에서도 깨지지 않음

## 주의사항
- BlockCards는 수정하지 말 것 (이미 coaching 통합됨)
- UnifiedTimeline, EditingRhythmCard 수정 없음
- TabCoaching의 HighlightBox 컴포넌트 + verdictStyle/verdictIcon 함수를 TabAnalysis에서 재사용
- translateFieldNames 함수도 import 필요
