# WakaLab <!-- 서비스명은 WakaLab이나 인프라는 wakain 유지 --> — 프로젝트 설정

## 개요
- 서비스: 숏폼 마케팅 영상 분석 + 레시피 제공
- URL: https://wakalab.io <!-- TODO: 실제 도메인 wakain.site와 통일 필요한지 확인 -->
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

### ⚠️ 배포 매핑 (절대 규칙)
| 서비스 | CF Pages 프로젝트 | 도메인 |
|--------|-------------------|--------|
| WakaLab 앱 | `wakalab-app` | app.wakalab.io |
| WakaLab 랜딩 | `wakalab-landing` | wakalab.io |
| (레거시) | `wakain` | wakain.pages.dev |

**`--project-name wakain` 사용 금지!** → 반드시 `wakalab-app` 사용

```bash
# 통합 배포 (권장)
bash scripts/deploy.sh <버전번호>

# 수동 배포 시
# 프론트: Cloudflare Pages → wakalab-app (⚠️ wakain 아님!)
cd frontend && npx wrangler pages deploy dist --project-name wakalab-app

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
- 최신 버전: v80 (00173-b4v)
- 최신 커밋: 5967b71
