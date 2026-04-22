# R55-fix: 블록카드 썸네일 strip + 알파 라벨 수정

## 수정 1: 블록카드 매칭 씬 썸네일 전체 표시
- `BlockCards.tsx`에서 매칭 씬의 썸네일을 **전부** 가로 strip으로 표시
- 현재 대표 1개만 → 매칭되는 모든 씬의 썸네일 나열
- 스타일: 가로 스크롤 strip, 각 썸네일 40x56px 정도

## 수정 2: fomo → 긴급성
- `frontend/src/lib/recipe-utils.ts`에서 ALPHA 라벨 중 `fomo` 한국어를 "놓칠까봐" → "긴급성"으로 변경
- ko.json에도 해당 키가 있으면 변경

## 완료 기준
- [ ] 블록카드에 매칭 씬 썸네일 전부 표시
- [ ] fomo 한국어 라벨 "긴급성"
- [ ] npm run build 통과
