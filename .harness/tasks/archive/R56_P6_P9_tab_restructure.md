# R56 P6~P9: 탭 간 섹션 재배치 + 상세 데이터 정리

## P6: 콘텐츠 포지셔닝 → 레시피탭 최상단 이동

### 현재
- 상세 데이터탭(TabDetail)에 PositioningCard 있음
- 레시피탭(TabRecipe)에는 CoreFormulaCard가 첫 번째

### 변경
- TabRecipe: PositioningCard를 **CoreFormulaCard 위**, 최상단에 배치
- TabDetail: PositioningCard 제거 (이동했으므로)
- PositioningCard 컴포넌트 자체는 수정 없음, import 위치만 변경

---

## P7: 편집 리듬 → 타임라인탭으로 이동

### 현재
- 상세 데이터탭에 EditingRhythmCard 있음 (컷 리듬, 어텐션 아크, 템포, 총 컷 수, 평균 컷 길이)

### 변경
- TabTimeline: BlockCards 아래에 EditingRhythmCard 추가
- TabDetail: EditingRhythmCard 제거
- EditingRhythmCard 컴포넌트 자체는 수정 없음

---

## P8: 상세 데이터탭 정리 — 참여도 트리거 + 영상 메타 숨김

### 참여도 트리거 삭제
- TabDetail에서 EngagementSection 내의 트리거 부분(rewatch_triggers, share_triggers, comment_triggers) 숨김
- EngagementSection 컴포넌트에서 트리거 렌더링 제거 또는 조건부 숨김
- 백엔드 데이터는 유지 (프론트에서만 숨김)

### 영상 메타 삭제
- TabDetail에서 MetaInfoCard 제거
- 백엔드 데이터는 유지 (프론트에서만 숨김)

---

## P9: 인물/제품 노출 비율 → 레시피탭에 추가

### 데이터 소스
- 제품 노출: `meta.product_exposure_pct` (이미 있음, 정수 %)
- 인물 노출: `meta.human_presence` (has_face, type, face_exposure)
  - face_exposure: full/partial/none (비율 % 없음)
  - ⚠️ 현재 face_exposure_pct 필드 없음

### 프론트 표시 (현재 데이터 기준)
- 레시피탭에 간단한 카드/섹션 추가:
  ```
  📊 노출 비율
  제품: 65%  ████████████░░░░░░
  인물: 출연 (전면 노출)
  ```
- face_exposure를 시각화: full→"전면 노출", partial→"부분 노출", none→"미출연"
- `human_presence.type`도 표시: presenter/model/narrator/none

### 위치
- 레시피탭에서 핵심 메트릭 근처 또는 영상 연출 섹션 안에 포함

---

## 수정 파일 요약

| Phase | 파일 | 변경 |
|-------|------|------|
| P6 | TabRecipe.tsx | PositioningCard 추가 (최상단) |
| P6 | TabDetail.tsx | PositioningCard 제거 |
| P7 | TabTimeline.tsx | EditingRhythmCard 추가 |
| P7 | TabDetail.tsx | EditingRhythmCard 제거 |
| P8 | EngagementSection.tsx 또는 TabDetail.tsx | 트리거 숨김 |
| P8 | TabDetail.tsx | MetaInfoCard 제거 |
| P9 | TabRecipe.tsx | 노출 비율 섹션 추가 |
| P9 | (신규) ExposureCard.tsx 또는 기존 섹션 내 추가 |

## 완료 기준
- [ ] 레시피탭 최상단에 콘텐츠 포지셔닝
- [ ] 타임라인탭에 편집 리듬
- [ ] 상세 데이터에서 참여도 트리거 안 보임
- [ ] 상세 데이터에서 영상 메타 안 보임
- [ ] 레시피탭에 제품/인물 노출 비율 표시
- [ ] npm run build 통과
