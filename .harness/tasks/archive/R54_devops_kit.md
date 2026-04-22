# R54: 크랩스 DevOps Kit — 3계층 개발 인프라 구축

> 상태: 승인됨
> 범위: 조직 레벨 (전 프로젝트 공통) + WakaLab 프로젝트 적용

---

## 배경

현재 문제:
- 포지 태스크마다 반복 설명 (빌드 명령, 금지 사항, 검증 방법)
- 수동 검증 (build + syntax → 브릿지가 매번 실행)
- 수동 배포 (gcloud builds submit → gcloud run deploy → wrangler pages deploy)
- 진행상황 추적 → 브릿지 기억 의존
- 코딩 규칙 → 태스크마다 다시 작성

참고: manager-orchestrator 8-Phase 시스템, Claude Code .claude/ 스코프 설정

---

## 구조

```
~/.openclaw/workspace-coder/
│
├── .harness/                          # Layer 1: 프로세스 (불변)
│   ├── PROCESS.md                     # PDCA 프로세스 + 8-Phase 정의
│   ├── TEMPLATE.md                    # 태스크 명세서 표준 형식
│   ├── REVIEW_CHECKLIST.md            # Check 단계 체크리스트
│   └── progress.json                  # 전 프로젝트 진행 추적
│
├── .claude/                           # Layer 2: 스킬 (스택별, 인프라 무관)
│   ├── CLAUDE.md                      # 크랩스 공통 원칙
│   └── skills/
│       ├── quality.md                 # 코드 품질 규칙
│       ├── react-typescript.md        # React/TS 패턴
│       ├── fastapi-python.md          # FastAPI/Python 패턴
│       └── gemini-prompt.md           # Gemini 프롬프트 작성법
│
├── scripts/                           # 공통 스크립트
│   └── validate-python.sh            # Python syntax 검증 (공통)
│
└── projects/
    └── wakain/
        ├── CLAUDE.md                  # Layer 3: WakaLab 프로젝트별
        └── scripts/
            ├── validate.sh            # WakaLab 전체 검증
            └── deploy.sh              # WakaLab 배포 (CF + GCR)
```

---

## Layer 1: `.harness/` — 프로세스 (불변)

### 1-1. PROCESS.md

```markdown
# 크랩스 개발 프로세스

## PDCA + 8-Phase

### Plan (P1~P2)
- P1 계획 수립: 브릿지가 태스크 정의 + TEMPLATE.md 기반 명세서 작성
- P2 설계 확인: 기존 아키텍처 영향 범위 확인 + 주인님 승인

### Do (P3~P4)
- P3 포지 위임: 명세서 + CLAUDE.md 자동 로드
- P4 포지 실행: 코딩 + 자체 검증 (validate.sh)

### Check (P5~P6)
- P5 자동 검증: validate.sh 실행 (build + syntax + lint)
  - 실패 시 → 포지에게 자동 재수정 요청 (최대 3회)
  - 3회 실패 → 브릿지 에스컬레이션 → 주인님 보고
- P6 브릿지 코드 리뷰: REVIEW_CHECKLIST.md 기준 확인

### Act (P7~P8)
- P7 커밋 + 배포: 브릿지가 커밋 → deploy.sh 실행
- P8 결과 보고: 주인님께 변경사항 + 배포 버전 보고 + progress.json 업데이트

## 원칙
1. 브릿지는 코드를 직접 쓰지 않는다 (조율만)
2. 포지는 커밋/배포하지 않는다 (코딩만)
3. 검증 없이 커밋하지 않는다
4. 승인 없이 배포하지 않는다
5. progress.json은 매 Act 완료 시 업데이트
```

### 1-2. TEMPLATE.md

```markdown
# R{번호}: {제목}

> 상태: 대기 | 승인 | 진행 | 완료
> 대상: {파일/모듈 목록}
> 예상: {시간}
> 의존: {선행 태스크, 없으면 없음}

## 변경 사항
{구체적 변경 내용. 코드 수준으로 상세하게}

## 완료 기준
- [ ] {체크리스트 항목}

## 하지 말 것
- ❌ {금지 사항}

## 검증
```bash
# 프로젝트 validate.sh가 자동 실행됨
# 추가 검증이 필요하면 여기에
```
```

### 1-3. REVIEW_CHECKLIST.md

```markdown
# 코드 리뷰 체크리스트

## 필수 (모든 PR)
- [ ] validate.sh 통과 (build + syntax)
- [ ] 기존 기능 동작 확인 (회귀 없음)
- [ ] import 경로 호환성 확인
- [ ] git commit 하지 않음 (포지)

## 프론트엔드
- [ ] `any` 타입 사용 없음
- [ ] 새 텍스트는 `t()` 사용 (i18n)
- [ ] ko/en/ja 3개 언어 키 추가
- [ ] text-gray-700 이상 (가독성)
- [ ] null/empty → 섹션 숨김

## 백엔드
- [ ] try/except + logger.error (에러 핸들링)
- [ ] temperature=0 (Gemini API)
- [ ] 타입 힌트 사용
- [ ] 소구 타입 7종 체계 준수

## 파이프라인 프롬프트
- [ ] Language Rules 포함
- [ ] JSON 응답 예시 포함
- [ ] 경계 조건 명시
```

### 1-4. progress.json

```json
{
  "projects": {
    "wakain": {
      "current_version": "v18",
      "last_revision": "00154-ckn",
      "last_commit": "643878a",
      "last_deploy": "2026-03-16T09:57:00+09:00",
      "rounds": {
        "R53": { "status": "completed", "description": "프롬프트 통합 업그레이드" },
        "R54": { "status": "in_progress", "description": "DevOps Kit 구축" }
      }
    }
  },
  "updated_at": "2026-03-16T10:00:00+09:00"
}
```

---

## Layer 2: `.claude/` — 스킬 (스택별)

### 2-1. CLAUDE.md (크랩스 공통)

```markdown
# CRABs Development Guidelines

## 회사
- CRABs (Creator's AI Bridge) — AI 영상 제작 스타트업
- 대표: 김태영

## 개발 프로세스
- PDCA 8-Phase 준수 (`.harness/PROCESS.md` 참조)
- 태스크 명세서 기반 작업 (`.harness/TEMPLATE.md` 형식)

## 에이전트 규칙
- 코드 수정 후 반드시 프로젝트의 `scripts/validate.sh` 실행
- git commit 하지 말 것 (브릿지가 검증 후 커밋)
- git push 하지 말 것
- 배포 명령 실행하지 말 것

## 코드 품질
- `.claude/skills/quality.md` 참조

## 스택별 규칙
- React/TypeScript → `.claude/skills/react-typescript.md`
- FastAPI/Python → `.claude/skills/fastapi-python.md`
- Gemini 프롬프트 → `.claude/skills/gemini-prompt.md`

## 프로젝트별 설정
- 각 프로젝트의 `CLAUDE.md` 참조 (빌드/배포/환경변수)
```

### 2-2. skills/quality.md

```markdown
# 코드 품질 규칙 (전 프로젝트 공통)

## 에러 핸들링
- 모든 외부 API 호출에 try/except (또는 try/catch)
- 에러 로깅 필수 (logger.error / console.error)
- 사용자에게 의미 있는 에러 메시지

## 타입 안전
- `any` 사용 금지 → `unknown` + 타입 가드
- 함수 매개변수/반환값 타입 명시

## 로깅
- 주요 단계마다 logger.info
- 에러 시 logger.error + exc_info=True (Python) / stack trace

## 보안
- API 키 하드코딩 금지 → 환경변수
- SQL 인젝션 방지 → 파라미터 바인딩
- 사용자 입력 검증 필수

## 파일 크기
- 목표: 파일당 500줄 이하
- 500줄 초과 시 분할 검토
- 1,000줄 초과 금지
```

### 2-3. skills/react-typescript.md

```markdown
# React/TypeScript 패턴

## 컴포넌트
- 함수형 컴포넌트 + TypeScript
- Props 인터페이스 명시적 정의
- 큰 컴포넌트 → 커스텀 훅 분리 (300줄 기준)

## 상태 관리
- React Query (서버 상태) / useState (로컬)
- 전역 상태 최소화

## i18n
- 모든 사용자 표시 텍스트는 `t()` 사용
- ko/en/ja 3개 언어 키 동시 추가
- 키 네이밍: `{페이지}.{섹션}.{항목}`

## 스타일
- Tailwind CSS
- 텍스트 가독성: body text min `text-gray-700`
- 테이블 body min `text-sm` (14px)
- `text-gray-400`은 placeholder/inactive만

## import
- 절대 경로: `@/components/...`, `@/lib/...`
- 분리 후 기존 import 경로 호환 유지 (re-export)
```

### 2-4. skills/fastapi-python.md

```markdown
# FastAPI/Python 패턴

## API 라우트
- 타입 힌트 필수 (Pydantic 모델)
- 에러 응답: HTTPException + 적절한 status_code
- 라우트별 로깅

## 비동기
- I/O 작업은 async/await
- CPU 집약 작업은 BackgroundTasks

## Gemini API
- temperature=0 (분류/구조화 작업)
- response_mime_type="application/json"
- make_client() 사용 (중복 생성 금지)
- 재시도: retry.py의 retry_on_gemini_error 사용

## DB (Supabase)
- RLS 정책 확인
- 마이그레이션 파일로 스키마 변경

## 파이프라인
- 각 단계 함수에 try/except + 로깅
- 스키마 검증 (Pydantic)
- 중간 결과 저장 (부분 실패 대응)
```

### 2-5. skills/gemini-prompt.md

```markdown
# Gemini 프롬프트 작성법

## 구조 (P10 기준)
1. 역할 지정: "You are a {역할} for shortform marketing videos."
2. 입력 컨텍스트: Video Context (제품명, 카테고리 등)
3. 태스크 정의: 구체적 분류 기준 + 예시
4. 분류 체계: 각 항목별 정의 + sub 타입 + 예시 + 주의사항
5. Language Rules: 영어 키 + 출력 언어 규칙
6. 응답 형식: JSON 스키마 + 예시

## 필수 요소
- 각 분류 항목마다 예시 2개 이상
- 경계 조건 명시 ("이것은 A가 아니라 B이다")
- 좋은 예 / 나쁜 예 구분
- JSON 응답 예시 포함

## 소구 타입 체계 (전 파이프라인 공통)
상위 7종: composition / function / experience / trust / value / comparison / emotion
세부 18종: ingredient, origin, spec_data, feature_demo, manufacturing, ...

## 전략 태그 5종
experience_shift / loss_aversion / info_preempt / social_evidence / price_anchor

## 알파 기법 21종
emotion(8) + structure(8) + connection(5)

## 블록 타입 11종
hook / authority / benefit / proof / differentiation / social_proof / cta / pain_point / demo / promotion / other

## hook_sub 7종
curiosity / price / fomo / question / shock / empathy / trend
```

---

## Layer 3: WakaLab 프로젝트별

### 3-1. projects/wakain/CLAUDE.md

```markdown
# WakaLab (wakain) — 프로젝트 설정

## 개요
- 서비스: 숏폼 마케팅 영상 분석 + 레시피 제공
- URL: https://wakalab.io
- GitHub: https://github.com/ipsmartkim-wakawaka/wakain.git

## 스택
- Frontend: React + Vite + Tailwind + shadcn/ui
- Backend: FastAPI + Gemini 2.5 Flash
- DB: Supabase (PostgreSQL)
- 배포: Cloudflare Pages (프론트) + Cloud Run asia-northeast3 (백엔드)

## 디렉토리 구조
```
frontend/src/          # React 프론트엔드
backend/app/           # FastAPI 백엔드
core/pipeline/         # 분석 파이프라인 (P01~P13)
core/schemas/          # Pydantic 스키마
```

## 빌드/검증
```bash
# 프론트엔드
cd frontend && npm run build

# 백엔드 Python syntax
python3 -c "import ast, pathlib; [ast.parse(p.read_text()) for p in pathlib.Path('backend').rglob('*.py') if '__pycache__' not in str(p)]; [ast.parse(p.read_text()) for p in pathlib.Path('core').rglob('*.py') if '__pycache__' not in str(p)]; print('OK')"
```

## 배포
```bash
# 프론트: Cloudflare Pages
cd frontend && npx wrangler pages deploy dist --project-name wakain

# 백엔드: Cloud Run
gcloud builds submit --tag "asia-northeast3-docker.pkg.dev/bridge-487513/wakain/wakain-api:v{VERSION}" --project bridge-487513 --region asia-northeast3
gcloud run deploy wakain-api --image "asia-northeast3-docker.pkg.dev/bridge-487513/wakain/wakain-api:v{VERSION}" --region asia-northeast3 --project bridge-487513 --allow-unauthenticated --memory 2Gi --cpu 1 --concurrency 4 --timeout 600 --min-instances 0 --max-instances 3
```

## 환경 변수
- SUPABASE_URL: https://btektycyknkqetmfmywc.supabase.co
- GEMINI_API_KEY: (환경변수)
- Cloud Run project: bridge-487513

## i18n
- 기본: 한국어 (ko)
- 지원: ko, en, ja
- 경로: /en/app/analyze, /ja/app/analyze

## 현재 상태
- 최신 버전: v18 (00154-ckn)
- 최신 커밋: 643878a
```

### 3-2. projects/wakain/scripts/validate.sh

```bash
#!/bin/bash
set -e

echo "🔍 WakaLab 검증 시작..."

# 1. 프론트엔드 빌드
echo "📦 Frontend build..."
cd "$(dirname "$0")/../../frontend"
npm run build 2>&1 | tail -3
echo "✅ Frontend OK"

# 2. Python syntax
echo "🐍 Python syntax check..."
cd "$(dirname "$0")/.."
python3 -c "
import ast, pathlib
errors = []
for d in ['backend', 'core']:
    for p in pathlib.Path(d).rglob('*.py'):
        if '__pycache__' not in str(p):
            try: ast.parse(p.read_text())
            except SyntaxError as e: errors.append(f'{p}: {e}')
if errors:
    for e in errors: print(f'❌ {e}')
    exit(1)
print('✅ Python syntax OK')
"

# 3. any 타입 체크
echo "🔎 TypeScript any check..."
cd "$(dirname "$0")/../../frontend"
ANY_COUNT=$(grep -rn "as any\|: any\|<any>" src/ --include="*.ts" --include="*.tsx" 2>/dev/null | wc -l | tr -d ' ')
if [ "$ANY_COUNT" -gt 0 ]; then
    echo "⚠️ any 타입 $ANY_COUNT곳 발견"
    grep -rn "as any\|: any\|<any>" src/ --include="*.ts" --include="*.tsx" 2>/dev/null
else
    echo "✅ any 타입 0개"
fi

# 4. Report_v1 잔존 체크
V1_COUNT=$(grep -rn "Report_v1" src/ --include="*.ts" --include="*.tsx" 2>/dev/null | wc -l | tr -d ' ')
if [ "$V1_COUNT" -gt 0 ]; then
    echo "⚠️ Report_v1 참조 $V1_COUNT곳 잔존"
else
    echo "✅ Report_v1 잔존 0개"
fi

echo ""
echo "🎉 전체 검증 완료!"
```

### 3-3. projects/wakain/scripts/deploy.sh

```bash
#!/bin/bash
set -e

VERSION=${1:?"Usage: deploy.sh <version_number>"}
PROJECT_DIR="$(dirname "$0")/.."

echo "🚀 WakaLab 배포 시작 (v$VERSION)..."

# 1. 검증 먼저
echo "🔍 검증 실행..."
bash "$(dirname "$0")/validate.sh"

# 2. 프론트엔드 배포
echo "📦 Frontend → Cloudflare Pages..."
cd "$PROJECT_DIR/frontend"
npx wrangler pages deploy dist --project-name wakain 2>&1 | tail -3

# 3. 백엔드 빌드
echo "🏗️ Backend build (v$VERSION)..."
cd "$PROJECT_DIR"
gcloud builds submit \
  --tag "asia-northeast3-docker.pkg.dev/bridge-487513/wakain/wakain-api:v$VERSION" \
  --project bridge-487513 --region asia-northeast3 2>&1 | tail -5

# 4. 백엔드 배포
echo "☁️ Backend → Cloud Run..."
gcloud run deploy wakain-api \
  --image "asia-northeast3-docker.pkg.dev/bridge-487513/wakain/wakain-api:v$VERSION" \
  --region asia-northeast3 --project bridge-487513 \
  --allow-unauthenticated --memory 2Gi --cpu 1 --concurrency 4 --timeout 600 \
  --min-instances 0 --max-instances 3 2>&1 | tail -3

echo ""
echo "🎉 배포 완료! v$VERSION"
```

---

## 완료 기준

- [ ] `.harness/PROCESS.md` 생성
- [ ] `.harness/TEMPLATE.md` 생성
- [ ] `.harness/REVIEW_CHECKLIST.md` 생성
- [ ] `.harness/progress.json` 생성 (WakaLab 현재 상태)
- [ ] `.claude/CLAUDE.md` 생성
- [ ] `.claude/skills/quality.md` 생성
- [ ] `.claude/skills/react-typescript.md` 생성
- [ ] `.claude/skills/fastapi-python.md` 생성
- [ ] `.claude/skills/gemini-prompt.md` 생성
- [ ] `projects/wakain/CLAUDE.md` 생성
- [ ] `projects/wakain/scripts/validate.sh` 생성 + 실행 권한
- [ ] `projects/wakain/scripts/deploy.sh` 생성 + 실행 권한
- [ ] validate.sh 실행 테스트 → 통과
- [ ] 기존 `.harness/tasks/` 파일은 그대로 유지 (삭제 안 함)

## 하지 말 것
- ❌ 기존 코드 수정
- ❌ 기존 .harness/tasks/ 파일 삭제
- ❌ git 관련 작업
