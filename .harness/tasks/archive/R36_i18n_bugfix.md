# R36: i18n 버그 수정 + 잔여 하드코딩 제거

## 태스크 1: AppShell switchLang URL 네비게이션 버그 수정

**파일:** `frontend/src/components/App/AppShell.tsx`

**현재 문제:** `switchLang` 함수가 `i18n.changeLanguage(next)`만 호출하고 URL을 변경하지 않음.
i18n detection order가 `['path', 'navigator']`이므로 LangSync가 URL 기반으로 언어를 원복시킴.

**수정 방법:** `Layout.tsx`의 `switchLang` 로직을 참고하여 URL 네비게이션 추가:

```typescript
function switchLang(next: Lang) {
  setLangOpen(false);
  i18n.changeLanguage(next);
  if (user) updatePreferredLanguage(next).catch(() => {});
  // URL 경로 업데이트 (Layout.tsx와 동일 패턴)
  const currentPrefix = lang === 'ko' ? '' : `/${lang}`;
  let path = location.pathname;
  if (currentPrefix && path.startsWith(currentPrefix)) {
    path = path.slice(currentPrefix.length) || '/';
  }
  const newPrefix = next === 'ko' ? '' : `/${next}`;
  const newPath = newPrefix + (path === '/' ? '' : path);
  navigate(newPath || '/');
}
```

**검증:** 앱 화면(`/app/analyze` 등)에서 언어 변경 시 URL이 `/en/app/analyze` 등으로 변경되고 UI가 실제로 번역되는지 확인.

---

## 태스크 2: VideoSummaryCard.tsx 한국어 하드코딩 → i18n

**파일:** `frontend/src/components/Report/VideoSummaryCard.tsx`

하드코딩된 툴팁 텍스트를 전부 `t()` 키로 교체:
- 훅 강도 (Hook Strength) 설명, 등급 3개, note
- 시각 변화량 (Visual Dynamics) 설명, 등급 3개, note
- 소구 분포 (Claim Distribution) 설명, 유형 3개

**번역키 패턴:** `report.tooltip_hook_title`, `report.tooltip_hook_desc`, `report.tooltip_hook_strong`, 등

ko.json, en.json, ja.json 모두 추가할 것.

---

## 태스크 3: VisualSection.tsx 한국어 → i18n

**파일:** `frontend/src/components/Report/VisualSection.tsx`

- "컷" → `t('report.cuts')`
- "초/컷" → `t('report.sec_per_cut')`  
- "씬" → `t('report.scene')`

---

## 태스크 4: EngagementSection.tsx 한국어 → i18n

**파일:** `frontend/src/components/Report/EngagementSection.tsx`

- "0 ~ 3초" → `t('report.first_3s')`
- "0 ~ 8초" → `t('report.first_8s')`

---

## 태스크 5: TabCoaching.tsx 한국어 → i18n

**파일:** `frontend/src/components/Report/tabs/TabCoaching.tsx`

- "제작가이드" → `t('report.production_guide')`

---

## 태스크 6: ComparePage.tsx "초" 단위 → i18n

**파일:** `frontend/src/pages/ComparePage.tsx`

- 498행: `` `${val}초` `` → `` `${val}${t('common.seconds')}` ``
- 499행: 동일 패턴

---

## 공통 규칙
- 모든 번역키는 `ko.json`, `en.json`, `ja.json` 3개 파일에 추가
- 기존 키 구조와 네이밍 컨벤션 유지
- `useTranslation` import 누락 없도록 확인
- 빌드 에러 없이 `npm run build` 통과할 것
