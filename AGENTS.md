# AGENTS.md — WakaLab (wakain)

> AI 숏폼 마케팅 영상 분석 서비스. 영상 넣으면 → 왜 잘되는지 + 어떻게 복제하는지.

## 프로젝트 구조

```
wakain/
├── frontend/     # React + Vite + Tailwind (TypeScript)
├── backend/      # FastAPI (Python) — Cloud Run
├── analyzer/     # 영상 분석 파이프라인 엔진
├── core/         # 공유 모듈 (Gemini utils, orchestrator, schemas)
├── supabase/     # DB 마이그레이션
└── docs/         # 프로젝트 문서
```

## 기술 스택

| 레이어 | 기술 |
|--------|------|
| Frontend | React 19 + TypeScript + Vite + Tailwind v4 |
| Backend | FastAPI (Python) on Google Cloud Run |
| AI 분석 | Gemini 2.5 Flash / Flash Lite |
| STT | Soniox API |
| DB | Supabase (PostgreSQL) |
| 영상 저장 | Cloudflare R2 |
| 프론트 배포 | Cloudflare Pages |
| 백엔드 배포 | Cloud Run (asia-northeast3) |

## 빌드 & 실행

### Frontend

```bash
cd frontend
npm install          # 또는 pnpm install
npm run dev          # 개발 서버 (Vite)
npm run build        # 프로덕션 빌드 (tsc -b && vite build)
npm run lint         # ESLint
npm run preview      # 빌드 결과 미리보기
```

### Backend

```bash
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload   # 개발 서버
```

### Analyzer

```bash
cd analyzer
pip install -r requirements.txt
python main.py                  # 분석 파이프라인 실행
```

## 환경 변수

- `frontend/.env` — Supabase URL/Key, API URL (VITE_ prefix)
- `backend/.env` — Supabase, R2, Gemini, Soniox 키
- 민감한 키는 절대 커밋하지 않는다

## 코드 스타일

### Frontend (TypeScript)
- TypeScript strict mode 활성화
- ESLint + react-hooks + react-refresh 플러그인
- Tailwind v4 유틸리티 클래스 사용
- 컴포넌트: `src/components/` (기능별 하위 폴더)
- 페이지: `src/pages/` (라우트별 1파일)
- i18n: `src/locales/` (ko/en/ja)

### Backend (Python)
- FastAPI 라우터 패턴
- 타입 힌트 필수
- `app/` 디렉토리 구조

## Git 규칙

- 브랜치: `develop` (메인 개발), `main` (프로덕션)
- 커밋 메시지: `[영역] 변경 내용` (예: `[frontend] Hero 섹션 CTA 개선`)
- PR 전 `lint` + `build` 통과 필수

## 배포

- **Frontend**: Cloudflare Pages — `develop` 브랜치 푸시 시 자동 빌드 (외부 담당자 관리)
- **Backend**: Cloud Run — `cloudbuild.yaml` 기반, `asia-northeast3` 리전
- 상세: `DEPLOY.md` 참조

## 핵심 문서

| 파일 | 내용 |
|------|------|
| `ARCHITECTURE.md` | 14단계 분석 파이프라인 상세 |
| `SPEC_WAKALAB_v4.md` | 최신 제품 스펙 |
| `PIPELINE.md` | 파이프라인 기술 상세 |
| `WAKALAB_PRD.md` | 제품 요구사항 |
| `DEPLOY.md` | 배포 가이드 |
| `TODO.md` | 현재 할일 목록 |

## 주의사항

- 분석 파이프라인은 14단계 순차/병렬 혼합 구조. `ARCHITECTURE.md`를 반드시 읽고 수정할 것
- Gemini API 호출 비용 주의 — 불필요한 반복 호출 금지
- 프론트엔드 `.bak` 파일은 백업용, 무시해도 됨
- `core/` 모듈 수정 시 backend + analyzer 양쪽 영향 확인
