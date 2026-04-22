# R55: 타임라인탭 블록 기반 카드로 전환

## 배경
- 현재 타임라인탭이 **씬(scene) 단위**로 카드를 생성 → 34초 영상에 27개 카드 → 중복/과다
- 블록(script.blocks)은 5개인데, 씬은 27개 → 같은 대본이 여러 카드에 반복
- 이미 RecipeBlock에 `utterances[]`가 있고, 각 utterance에 `alpha`가 붙어있음

## 목표
**SceneCards를 BlockCards로 전환** — 블록 단위 카드, 카드 안에 utterance별 알파 + 매칭 씬

## 변경 범위
프론트엔드만. 백엔드/P10 변경 없음.

### 수정 파일
1. `frontend/src/components/Report/SceneCards.tsx` → **BlockCards.tsx로 리네이밍**
2. `frontend/src/components/Report/tabs/TabTimeline.tsx` — BlockCards 임포트로 변경

### BlockCards 구조

```
[블록 카드] — promotion (9:24~29:94) ▶재생
├── 📝 utterance 1: "팀장님한테 크게 혼났습니다" (9:24~10:86)
│   └── 🎭 story_arc  🔗 (없음)
├── 📝 utterance 2: "이 가격에 다 팔아, 너네가 책임져" (11:28~13:32)
│   └── 🎭 story_arc
├── 📝 utterance 3: "1리터 대용량 그린 주스" (13:5~15:0)
│   └── 🔄 contrast
├── ... (더 보기)
├── 📸 매칭 씬: 씬8~씬22 (썸네일 strip)
├── 🏷️ 소구: value 3건, composition 1건
└── 📊 변화량: 42 (평균 대비 ...)
```

### 핵심 로직
1. `data.script.blocks` 순회 (씬이 아닌 블록 기반)
2. 각 블록의 `utterances[]` → 발화별 텍스트 + 알파 태그 표시
3. 블록 `time_range`와 `data.visual.scenes`의 time_range 겹침으로 매칭 씬 계산
4. 매칭 씬의 소구(claims), 변화량(attention), 썸네일 집계
5. 블록이 0개인 경우 (utterances 비어있으면) → 블록 text만 표시

### ROLE_CONFIG 재활용
- 기존 ROLE_CONFIG는 블록 타입과 동일 (hook, promotion, cta 등)
- 블록 카드에 그대로 사용

### 씬 카드 vs 블록 카드 비교

| | 현재 (씬 카드) | 변경 후 (블록 카드) |
|---|---|---|
| 단위 | scene (27개) | block (5개) |
| 역할 태그 | scene.role | block.block |
| 대본 | 겹치는 블록 text | block.utterances[].text |
| 알파 | 겹치는 블록 alpha 1개 | utterance별 alpha |
| 소구 | 씬 time_range 매칭 | 블록 time_range 매칭 |
| 변화량 | 씬 구간 평균 | 블록 구간 평균 |
| 썸네일 | 씬 1개 | 매칭 씬 중 대표 1개 |

### utterances 비어있는 경우
- hook 블록은 utterances가 0개일 수 있음
- → 블록의 `text`를 직접 표시, alpha도 블록 레벨 alpha 사용

### i18n
- 기존 `sceneCards.*` 키를 `blockCards.*`로 추가 (ko/en/ja)
- 기존 키는 유지 (다른 곳에서 사용할 수 있으므로)

## 완료 기준
- [ ] BlockCards.tsx 생성 (블록 단위 카드)
- [ ] TabTimeline.tsx에서 BlockCards 사용
- [ ] utterance별 알파 태그 표시
- [ ] 매칭 씬 썸네일 표시 (대표 1개)
- [ ] 소구/변화량 블록 기준 집계
- [ ] i18n 키 추가 (ko/en/ja)
- [ ] `npm run build` 통과
- [ ] 기존 SceneCards.tsx는 삭제하지 말고 유지 (다른 곳에서 사용 가능)
