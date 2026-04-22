# R75: 랜딩/앱 분리 + Dev 환경 구축

## 목적
광고 집행 및 공동 개발을 위해 랜딩(마케팅)과 앱(분석 서비스)을 별도 리포로 분리하고,
Production/Dev 이중 환경을 구축한다.

## 최종 구조

```
Production:
  wakalab.io              → CF Pages (wakalab-landing)
  app.wakalab.io          → CF Pages (wakalab-app)
  wakain-api              → Cloud Run (기존)
  Supabase prod           → btektycyknkqetmfmywc (기존)

Development:
  dev.wakalab.io          → CF Pages (wakalab-landing, dev 브랜치)
  dev-app.wakalab.io      → CF Pages (wakalab-app, dev 브랜치)
  wakain-api-dev          → Cloud Run (같은 GCP 프로젝트)
  Supabase dev            → 새 프로젝트 (별도)
```

---

## Task 1: 코드 분리 — 공유 모듈 추출

### 설계
랜딩과 앱이 공유하는 코드를 먼저 정리한다.

**공유 모듈 (양쪽 모두 필요):**
- `lib/supabase.ts` — Supabase 클라이언트
- `contexts/AuthContext.tsx` — 인증
- `i18n.ts` + `locales/*.json` — 다국어
- `components/LangSync.tsx` — 언어 동기화
- `components/SEOHead.tsx` — SEO
- `types.ts` — 공통 타입

**랜딩 전용 (wakalab-landing):**
- `components/Landing/*` (9개 컴포넌트, ~1,130줄)
- `components/Layout.tsx` (186줄)
- `pages/LandingPage.tsx`
- `pages/LoginPage.tsx`
- `pages/ContactPage.tsx`
- `pages/CheckoutPage.tsx`, `CheckoutSuccessPage.tsx`

**앱 전용 (wakalab-app):**
- `components/App/*`, `components/Report/*`, `components/radar/*`
- `components/Compare/*`, `components/Admin/*`, `components/quota/*`
- `pages/AnalyzePage.tsx`, `ReportPage.tsx`, `RadarPage.tsx` 등
- `lib/api/*`, `lib/tracker/*`, `hooks/*`

### 수정 금지 파일 (@reference only)
- `core/*`, `backend/*` — 백엔드는 이 Task에서 건드리지 않음
- `.harness/*` — 프로세스 문서

### 수용 기준

#### 자동 검증 가능
- [ ] wakalab-landing: `npm run build` 통과
- [ ] wakalab-app: `npm run build` 통과
- [ ] 기존 wakain 리포: backend `python3 syntax check` 통과

#### AI 리뷰 검증
- [ ] 공유 모듈이 양쪽에서 정상 import
- [ ] 환경변수 하드코딩 없음
- [ ] 인증 플로우(로그인→앱 리디렉트) 정상

#### 파괴 테스트
- [ ] 랜딩에서 /app/* 접근 시 app.wakalab.io로 리디렉트
- [ ] 앱에서 비로그인 접근 시 로그인 페이지로 리디렉트

---

## Task 2: wakalab-landing 리포 세팅

### 산출물
```
wakalab-landing/
├── src/
│   ├── components/Landing/    ← 랜딩 컴포넌트
│   ├── components/Layout.tsx
│   ├── components/LangSync.tsx
│   ├── components/SEOHead.tsx
│   ├── contexts/AuthContext.tsx
│   ├── lib/supabase.ts
│   ├── locales/               ← ko.json, en.json, ja.json (랜딩 키만)
│   ├── pages/                 ← Landing, Login, Contact, Checkout
│   ├── App.tsx                ← 랜딩 라우팅만
│   ├── i18n.ts
│   └── main.tsx
├── package.json
├── vite.config.ts
├── tsconfig.json
├── tailwind.config.ts
└── .env.example
```

### 환경변수
```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_APP_URL=https://app.wakalab.io    # 앱으로 리디렉트용
VITE_API_URL=https://wakain-api-....run.app
```

### 수용 기준
- [ ] `npm run build` 통과
- [ ] `npm run dev`로 로컬 실행 시 랜딩 정상 표시
- [ ] 로그인 후 `VITE_APP_URL`로 리디렉트

---

## Task 3: wakalab-app 리포 세팅

### 산출물
```
wakalab-app/
├── src/
│   ├── components/App/
│   ├── components/Report/
│   ├── components/Compare/
│   ├── components/Admin/
│   ├── components/radar/
│   ├── components/quota/
│   ├── components/ui/
│   ├── components/LangSync.tsx
│   ├── components/ProtectedRoute.tsx
│   ├── components/PermissionGate.tsx
│   ├── contexts/AuthContext.tsx
│   ├── lib/                   ← api/, tracker/, supabase.ts 등
│   ├── hooks/
│   ├── locales/               ← ko.json, en.json, ja.json (앱 키만)
│   ├── pages/                 ← Analyze, Report, Radar 등
│   ├── App.tsx                ← 앱 라우팅만 (/app/* 없이 루트부터)
│   ├── i18n.ts
│   └── main.tsx
├── package.json
├── vite.config.ts
├── tsconfig.json
├── tailwind.config.ts
└── .env.example
```

### 환경변수
```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_LANDING_URL=https://wakalab.io    # 랜딩으로 리디렉트용
VITE_API_URL=https://wakain-api-....run.app
```

### 수용 기준
- [ ] `npm run build` 통과
- [ ] `npm run dev`로 로컬 실행 시 앱 정상 표시
- [ ] 비로그인 시 로그인 페이지 표시 (또는 랜딩으로 리디렉트)

---

## Task 4: CF Pages + DNS 설정

### CF Pages 프로젝트
1. `wakalab-landing` — GitHub 연결 (wakalab-landing 리포)
   - Production: main 브랜치 → wakalab.io
   - Preview: dev 브랜치 → dev.wakalab.io

2. `wakalab-app` — GitHub 연결 (wakalab-app 리포)
   - Production: main 브랜치 → app.wakalab.io
   - Preview: dev 브랜치 → dev-app.wakalab.io

### DNS 레코드 (wakalab.io zone)
```
wakalab.io          → CNAME wakalab-landing.pages.dev
app.wakalab.io      → CNAME wakalab-app.pages.dev
dev.wakalab.io      → CNAME wakalab-landing.pages.dev (preview)
dev-app.wakalab.io  → CNAME wakalab-app.pages.dev (preview)
```

### 수용 기준
- [ ] wakalab.io 접속 시 랜딩 표시
- [ ] app.wakalab.io 접속 시 앱 표시
- [ ] dev 서브도메인 접속 가능

---

## Task 5: Dev 백엔드 환경

### Cloud Run (같은 GCP 프로젝트: bridge-487513)
```bash
gcloud run deploy wakain-api-dev \
  --image "asia-northeast3-docker.pkg.dev/bridge-487513/wakain/wakain-api:dev" \
  --region asia-northeast3 \
  --project bridge-487513 \
  --allow-unauthenticated \
  --memory 1Gi --cpu 1 --concurrency 2 \
  --timeout 600 --min-instances 0 --max-instances 1 \
  --set-env-vars "SUPABASE_URL=${DEV_SUPABASE_URL},ENVIRONMENT=dev"
```

### Supabase Dev 프로젝트
- 새 프로젝트 생성 (주인님 대시보드에서)
- prod 스키마 복제 (migration SQL 실행)
- 테스트 데이터 별도

### 수용 기준
- [ ] wakain-api-dev Cloud Run 서비스 생성
- [ ] Dev Supabase 프로젝트 생성 + 스키마 복제
- [ ] dev 앱에서 dev 백엔드 → dev Supabase 연결 정상

---

## 작업 순서 (의존성)

```
T1 (코드 분리 설계) → T2 (landing 리포) → T3 (app 리포) → T4 (CF+DNS) → T5 (dev 환경)
                      ↑ 병렬 가능 ↑
```

## 주인님 확인 필요 사항
1. GitHub 리포 2개 생성: `wakalab-landing`, `wakalab-app` (ipsmartkim-wakawaka org)
2. Supabase dev 프로젝트 생성 (대시보드에서)
3. wakalab.io DNS zone 접근 — CF 대시보드 또는 API 토큰

## 예상 공수
- T1: 1시간 (브릿지 설계)
- T2: 2~3시간 (포지)
- T3: 2~3시간 (포지)
- T4: 1시간 (브릿지 — CF/DNS)
- T5: 1~2시간 (브릿지 — GCP/Supabase)
- **총: 7~10시간**
