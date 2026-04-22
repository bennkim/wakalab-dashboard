# R38: 디자인 시스템 Phase 1 — 디자인 토큰 + 공통 UI 컴포넌트

## 목표
- 디자인 토큰(CSS 변수) 정의로 색상/크기/간격 기준 확립
- 공통 UI 컴포넌트 7종 생성
- 가장 가독성 문제가 심한 페이지 3개(라이브러리, 분석, 비교)를 공통 컴포넌트로 마이그레이션

## 태스크 1: 디자인 토큰 (CSS 변수)

**파일:** `frontend/src/index.css`

기존 `:root`에 추가:

```css
:root {
  /* --- 기존 폰트 변수 유지 --- */

  /* Text Colors */
  --color-text-primary: #111827;     /* gray-900: 제목, 핵심 정보 */
  --color-text-secondary: #374151;   /* gray-700: 본문 */
  --color-text-muted: #6B7280;       /* gray-500: 보조 정보 */
  --color-text-placeholder: #9CA3AF; /* gray-400: 비활성, placeholder */

  /* Background */
  --color-bg-base: #fafafa;
  --color-bg-card: #ffffff;
  --color-bg-hover: #F9FAFB;        /* gray-50 */
  --color-bg-stripe: rgba(249,250,251,0.5);  /* gray-50/50 */
  --color-bg-accent: #111827;       /* gray-900: 버튼 primary */

  /* Border */
  --color-border: #E5E7EB;          /* gray-200 */
  --color-border-light: #F3F4F6;    /* gray-100 */

  /* Brand accent */
  --color-accent: #2563EB;          /* blue-600 */
  --color-accent-light: #EFF6FF;    /* blue-50 */

  /* Status */
  --color-success: #059669;         /* emerald-600 */
  --color-warning: #D97706;         /* amber-600 */
  --color-error: #DC2626;           /* red-600 */

  /* Radius */
  --radius-sm: 0.375rem;   /* 6px */
  --radius-md: 0.5rem;     /* 8px */
  --radius-lg: 0.75rem;    /* 12px */
  --radius-xl: 1rem;       /* 16px */
  --radius-full: 9999px;

  /* Shadow */
  --shadow-sm: 0 1px 2px rgba(0,0,0,0.05);
  --shadow-md: 0 4px 6px -1px rgba(0,0,0,0.07), 0 2px 4px -2px rgba(0,0,0,0.05);
}
```

## 태스크 2: 공통 UI 컴포넌트 생성

**디렉토리:** `frontend/src/components/ui/`

### 2-1. Button.tsx
```typescript
// variant: 'primary' | 'secondary' | 'ghost' | 'danger'
// size: 'sm' | 'md' | 'lg'
// primary: bg-gray-900 text-white hover:bg-gray-800 rounded-full
// secondary: border border-gray-200 text-gray-700 hover:bg-gray-50 rounded-full
// ghost: text-gray-500 hover:text-gray-900 hover:bg-gray-50 rounded-lg
// danger: bg-red-600 text-white hover:bg-red-700 rounded-full
// sm: px-3 py-1.5 text-sm
// md: px-5 py-2.5 text-sm
// lg: px-8 py-3.5 text-base
// disabled 상태, loading 상태 포함
// fullWidth prop 지원
```

### 2-2. Badge.tsx
```typescript
// variant: 'default' | 'success' | 'warning' | 'error' | 'info' | 'outline'
// size: 'sm' | 'md'
// default: bg-gray-100 text-gray-700
// success: bg-emerald-50 text-emerald-700
// warning: bg-amber-50 text-amber-700
// error: bg-red-50 text-red-700
// info: bg-blue-50 text-blue-700
// outline: border border-gray-200 text-gray-600
// sm: px-2 py-0.5 text-xs
// md: px-2.5 py-1 text-sm
```

### 2-3. Card.tsx
```typescript
// 기본: bg-white border border-gray-200/60 rounded-xl p-5
// hover prop: hover:shadow-md transition
// padding: 'none' | 'sm' | 'md' | 'lg'
// header prop (선택): 제목 + 설명 + 우측 액션
```

### 2-4. Table.tsx
```typescript
// <DataTable columns={[...]} data={[...]} />
// 헤더: text-gray-500 text-sm font-medium uppercase tracking-wider
// 행: text-gray-700 text-sm
// 짝수행: bg-gray-50/50 (stripe)
// hover: hover:bg-gray-50
// 빈 상태 메시지 지원
// 정렬 아이콘 (선택)
```

### 2-5. Input.tsx
```typescript
// 기본: border border-gray-200 rounded-lg px-3.5 py-2.5 text-sm
// focus: ring-2 ring-gray-900/10 border-gray-300
// error 상태: border-red-300 ring-red-500/10
// label prop (선택)
// helperText prop (선택)
// icon prop (선택, 좌측)
```

### 2-6. Select.tsx
```typescript
// 기본 스타일은 Input과 동일
// options: { value: string, label: string }[]
// placeholder 지원
```

### 2-7. Modal.tsx
```typescript
// overlay: bg-black/40 backdrop-blur-sm
// content: bg-white rounded-2xl shadow-2xl max-w-md
// header, body, footer 슬롯
// onClose, open props
// ESC 키 닫기
```

### 2-8. 추가: typography 유틸리티 (선택)
```css
/* index.css에 추가 */
.text-heading { @apply text-gray-900 font-semibold; }
.text-body { @apply text-gray-700 text-sm; }
.text-label { @apply text-gray-500 text-sm font-medium; }
.text-caption { @apply text-gray-400 text-xs; }
```

## 태스크 3: 라이브러리 페이지 마이그레이션

**파일:** `frontend/src/pages/LibraryPage.tsx`

- 인라인 테이블 → `<DataTable>` 사용
- 인라인 버튼 → `<Button>` 사용
- 인라인 뱃지 → `<Badge>` 사용
- 텍스트 색상: text-gray-400 → text-muted, text-gray-900 → text-primary 등

## 태스크 4: 분석 페이지 마이그레이션

**파일:** `frontend/src/pages/AnalyzePage.tsx`

- 인라인 Input → `<Input>` 사용
- 인라인 Button → `<Button>` 사용
- 인라인 Card → `<Card>` 사용

## 태스크 5: 비교 페이지 마이그레이션

**파일:** `frontend/src/pages/ComparePage.tsx`

- 인라인 테이블 → `<DataTable>` 또는 기존 구조에 토큰 적용
- 인라인 Badge/Button → 공통 컴포넌트
- 텍스트 색상 토큰 적용

## 가독성 핵심 규칙 (모든 마이그레이션에 적용)

1. **본문 텍스트 최소 `text-gray-700`** — text-gray-400/500은 보조 정보에만
2. **테이블 본문 최소 `text-sm`(14px)** — text-xs는 timestamp, 부가정보에만
3. **테이블 짝수행 stripe** — bg-gray-50/50
4. **테이블 hover** — hover:bg-gray-50
5. **테이블 헤더** — text-gray-500 text-sm font-medium (text-xs 금지)
6. **CTA 버튼** — 최소 py-2.5, 충분한 클릭 영역

## 공통 규칙
- 빌드 에러 없이 `npm run build` 통과할 것
- 기존 기능 동작에 영향 없을 것
- 새 컴포넌트에 TypeScript 타입 완비
- 각 컴포넌트는 export default + named export 모두 지원
