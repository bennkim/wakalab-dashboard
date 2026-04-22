# R111: 라이브러리를 jobs 기반으로 교체

## 목표
라이브러리 페이지가 분석 이력(jobs)을 직접 보여주도록 변경.
기존 library_items 의존 제거.

## 현재 문제
- library_items에 분석 결과가 안 들어감 (ReportPage 열어야만 insert)
- thumbnail_url 빈 문자열, source 불일치, 중복 insert
- jobs 테이블에 이미 모든 정보가 있음

## 변경 방향
LibraryPage가 `listJobs()` API를 사용해서 분석 이력을 직접 표시.

## 파일 수정

### 1. `frontend/src/pages/LibraryPage.tsx` — 전면 교체

기존 library_items 기반 → jobs 기반으로 변경.

**데이터 소스:**
- `listJobs()` (frontend/src/lib/api/analyze.ts에 이미 존재)
- 반환: `Job[]` — id, status, thumbnail_url(presigned), created_at, title, video_url 등

**UI 구조:**
```
[제목: 분석 이력]
[검색 + 필터(상태: 전체/완료/진행중/실패)]

[카드 그리드 2x4]
  각 카드:
    - 썸네일 (job.thumbnail_url — 이미 presigned URL)
    - 제목 (job.title 또는 job.source_url에서 추출)
    - 상태 배지 (completed=초록, processing=파랑, failed=빨강)
    - 생성일
    - 클릭 → /app/results/{job.id}
    - 삭제 버튼 (기존 DELETE /api/jobs/{id} 사용)

[비교 선택 기능 유지 — completed인 job만]
```

**제거:**
- library_items 관련 API 호출 전부 (getLibraryItems, addLibraryItem, updateLibraryItem, deleteLibraryItem)
- 즐겨찾기(⭐) 기능 (jobs에 is_starred 없음 — 추후 추가 가능)
- source 탭 (전체/분석/직접추가/레이더) — 모두 분석 이력이므로 불필요
- 모달 미리보기 — 클릭 시 바로 /app/results/{id}로 이동

**유지:**
- 비교 선택 기능 (compareIds, floating bar)
- 키워드 검색 (프론트에서 title 필터링)
- 페이지네이션 (jobs가 50개 제한이므로 당장은 불필요하지만 구조 유지)

### 2. `frontend/src/pages/ReportPage.tsx` — addLibraryItem 제거

line 47~58의 `addLibraryItem()` 호출 블록 전체 삭제.
더 이상 library_items에 insert하지 않음.

### 3. `frontend/src/components/App/AppShell.tsx` — 메뉴 이름

menuKeys에서 library의 key는 유지, i18n 라벨만 변경:
- ko: "라이브러리" → "분석 이력"
- en: "Library" → "History"  
- ja: "ライブラリ" → "分析履歴"

### 4. i18n 변경 (ko.json, en.json, ja.json)
- `menu.library` → "분석 이력" / "History" / "分析履歴"
- `menu.library_desc` → "분석한 영상 이력" / "Your analysis history" / "分析した動画の履歴"
- `library.title` → "분석 이력"
- `library.subtitle` → "분석한 영상을 확인하세요"
- `library.empty` → "아직 분석한 영상이 없습니다"
- `library.emptyHint` → "영상을 분석하면 여기에 표시됩니다"
- status 라벨 추가:
  - `library.statusCompleted` → "완료"
  - `library.statusProcessing` → "분석 중"
  - `library.statusFailed` → "실패"

### 5. types 확인
`frontend/src/types/index.ts`에 Job 타입이 있는지 확인.
없으면 analyze.ts에서 export하는 Job 타입 사용.

## 완료 기준
- [ ] 라이브러리 페이지에서 분석한 영상이 모두 표시됨
- [ ] 썸네일이 정상 표시됨 (jobs.thumbnail_url presigned URL)
- [ ] 카드 클릭 시 /app/results/{id}로 이동
- [ ] 완료/진행중/실패 상태 배지 표시
- [ ] 비교 선택 기능 작동
- [ ] ReportPage에서 addLibraryItem 호출 제거
- [ ] pnpm build 성공

## 주의사항
- listJobs()는 이미 presigned URL 변환 + deleted_at null 필터 포함
- library_items 테이블/API는 삭제하지 말 것 (향후 수동추가/레이더용)
- backend 수정 없음 (프론트만)
