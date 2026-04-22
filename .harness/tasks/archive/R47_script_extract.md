# R47: 단일 분석 — 대본 추출 기능

## 요약
단일 분석 결과 페이지(ReportPage)에서 영상의 대본(script)을 추출·표시하는 기능 추가.

## 위치
미리보기 영상 아래, "크로스 비교" 버튼 **위**에 "📝 대본 보기" 버튼 배치.

## 데이터 소스
`recipe_json.script.blocks[]` — 이미 프론트에 로드됨 (`recipeJson` state).

```json
{
  "text": "잠깐, 잠깐, 잠깐만요!",
  "block": "hook",
  "time_range": [0.12, 1.14],
  "utterances": [{"text": "...", "start": 0.12, "end": 1.14}]
}
```

## 구현 사항

### 1. 버튼
- `ReportPage.tsx`의 영상(`<video>`) 아래, 크로스 비교 버튼 위
- 아이콘: `FileText` (lucide-react)
- 텍스트: `t('reportPage.viewScript')` → "📝 대본 보기"
- 클릭 시 모달 토글

### 2. 모달 (ScriptModal 컴포넌트)
- **별도 컴포넌트**: `frontend/src/components/Report/ScriptModal.tsx`
- 헤더: "📝 대본" + 닫기(X) 버튼
- 본문: script.blocks[]를 시간순으로 표시
  - 각 행: `[00:00]` 타임스탬프 | 블록유형 태그(색상) | 텍스트
  - 타임스탬프 클릭 → 영상 해당 시점으로 이동 (onSeek 콜백)
  - 블록유형: `t('blockType.{block}')` 사용 (이미 i18n 있음)
- 하단: "전체 복사" 버튼 → 클립보드에 `[00:00] 텍스트\n...` 형태로 복사
- ESC 또는 바깥 클릭으로 닫기
- recipe_json에 script.blocks가 없으면 버튼 자체를 숨김

### 3. i18n
```
ko: { reportPage: { viewScript: "📝 대본 보기", scriptTitle: "대본", copyScript: "전체 복사", copied: "복사됨!", noScript: "대본 데이터가 없습니다" } }
en: { reportPage: { viewScript: "📝 View Script", scriptTitle: "Script", copyScript: "Copy All", copied: "Copied!", noScript: "No script data available" } }
ja: { reportPage: { viewScript: "📝 台本を見る", scriptTitle: "台本", copyScript: "全てコピー", copied: "コピー済み!", noScript: "台本データがありません" } }
```

### 4. 스타일
- 모달: 화면 우측에서 슬라이드인 또는 중앙 모달 (기존 UI 패턴 따름)
- 블록유형 태그: 기존 blockType 색상 체계 사용
- 타임스탬프: monospace, 클릭 가능(cursor-pointer, hover 색상)
- 반응형: 모바일에서도 사용 가능

## 변경 파일
- `frontend/src/components/Report/ScriptModal.tsx` (신규)
- `frontend/src/pages/ReportPage.tsx` (버튼 + 모달 연결)
- `frontend/src/locales/ko.json`, `en.json`, `ja.json`

## 완료 기준
- [ ] 영상 아래 "대본 보기" 버튼 표시
- [ ] 클릭 시 모달에 대본 표시 (시간 + 유형 + 텍스트)
- [ ] 타임스탬프 클릭 → 영상 해당 시점 재생
- [ ] "전체 복사" → 클립보드 복사
- [ ] script.blocks 없으면 버튼 숨김
- [ ] npm run build 에러 없음
- [ ] i18n ko/en/ja 3세트
