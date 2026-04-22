# AGENTS.md — WakaLab Frontend

> React 19 + TypeScript + Vite + Tailwind v4 SPA

## 빌드 & 실행

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # tsc -b && vite build → dist/
npm run lint         # ESLint 검사
```

## 디렉토리 구조

```
src/
├── components/
│   ├── App/          # 앱 셸, 라우팅
│   ├── Landing/      # 랜딩페이지 컴포넌트
│   ├── Report/       # 분석 리포트 (현재 버전)
│   ├── Report_v1/    # 리포트 v1 (레거시)
│   ├── Layout.tsx    # 공통 레이아웃
│   ├── ProtectedRoute.tsx
│   ├── SEOHead.tsx
│   └── Toast.tsx
├── pages/            # 라우트별 페이지
├── contexts/         # React Context
├── hooks/            # 커스텀 훅
├── lib/              # 유틸리티
├── locales/          # i18n (ko/en/ja)
├── types/            # TypeScript 타입 정의
└── data/             # 정적 데이터
```

## 코드 규칙

- TypeScript strict mode (noUnusedLocals, noUnusedParameters 포함)
- Tailwind v4 유틸리티 클래스 — CSS 파일 최소화
- 컴포넌트는 기능별 폴더 그룹핑
- i18n: `useTranslation()` 훅 사용, 하드코딩 텍스트 금지
- Supabase 클라이언트: `src/lib/` 에서 초기화

## 환경 변수 (VITE_ prefix 필수)

- `VITE_SUPABASE_URL` — Supabase 프로젝트 URL
- `VITE_SUPABASE_ANON_KEY` — Supabase anon key
- `VITE_API_URL` — Backend API URL

## 주의사항

- `Report_v1/`은 레거시. 새 기능은 `Report/`에 추가
- `.bak` 파일은 무시
- 빌드 결과(`dist/`)는 Cloudflare Pages로 배포 — 직접 배포 권한 없음
- 라우팅: react-router-dom v7, SPA 모드
