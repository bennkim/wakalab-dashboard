# R101: 공식 페이지(TabFormula) 섹션 순서 재배치

## 목표
분석 결과 페이지 Formula 탭에서 "이 영상이 뭘 파는지"를 최상단에 보여주도록 섹션 순서 변경.
흐름: **뭘 팔아? → 어떻게 팔아? → 잘 먹혔어?**

## 파일
`frontend/src/components/Report/tabs/TabFormula.tsx`

## 현재 순서 (JSX return 내부)
```
❶ 영상 헤더 (이름, 카테고리, 플랫폼, 타겟)
❷ 메트릭 카드 6개
❸ 에너지 미니맵
❹ 훅 요약 (HookAnalysisV3)
❺ 구조 플로우 + 스타일
❻ 설득 공식 (core_persuasion)
❼ 핵심 셀링 포인트 (core_selling_point)
❽ 주요 소구 (claim_groups 상위 3개)
❾ 전체 소구 (AppealPointsCard)
❿ 스타일 구성비
```

## 변경 후 순서
```
❶ 영상 헤더 (이름, 카테고리, 플랫폼) ← 타겟 문구 제거
❼ 핵심 셀링 포인트 (core_selling_point) ← 2번째로 이동
❽ 주요 소구 (claim_groups 상위 3개) ← 3번째로 이동
❷ 메트릭 카드 6개
❸ 에너지 미니맵
❹ 훅 요약 (HookAnalysisV3)
❺ 구조 플로우 + 스타일
❻ 설득 공식 (core_persuasion)
❾ 전체 소구 (AppealPointsCard)
❿ 스타일 구성비
```

## 수정 내용 상세

### 1. 타겟 문구 제거 (❶ 영상 헤더 안)
현재 line 약 230~233:
```tsx
{targetAudience && (
  <p className="mt-2 text-xs text-blue-600 bg-blue-50 inline-block px-2 py-0.5 rounded-full">
    🎯 {targetAudience}
  </p>
)}
```
→ **이 블록 삭제** (주요 소구에서 이미 타겟 정보를 충분히 전달)

### 2. ❼ 핵심 셀링 포인트 JSX 블록을 ❶ 바로 아래로 이동
현재 위치: `{/* ❼ 핵심 셀링 포인트 */}` 블록 전체를 잘라서
→ `{/* ❶ 영상 헤더 */}` 바로 다음으로 옮기기

### 3. ❽ 주요 소구 JSX 블록을 ❼ 바로 아래로 이동
현재 위치: `{/* ❽ 주요 소구 */}` 블록 전체를 잘라서
→ 이동된 ❼ 바로 다음으로 옮기기

### 주의
- 컴포넌트 내부 코드 변경 없음 (JSX 블록 순서만 이동)
- import, state, 로직 변경 없음
- 번호 주석(❶~❿)을 새 순서에 맞게 업데이트

## 완료 기준
- [ ] 핵심 셀링 포인트가 영상 헤더 바로 다음에 렌더링됨
- [ ] 주요 소구가 셀링 포인트 바로 다음에 렌더링됨
- [ ] 타겟 문구(🎯) 제거됨
- [ ] pnpm build 성공
- [ ] 기존 기능/props 깨지지 않음
