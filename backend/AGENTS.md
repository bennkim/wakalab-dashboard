# AGENTS.md — WakaLab Backend

> FastAPI 기반 API 서버. Google Cloud Run (asia-northeast3) 배포.

## 빌드 & 실행

```bash
cd backend
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

## 디렉토리 구조

```
backend/
├── app/
│   ├── main.py           # FastAPI 앱 엔트리포인트
│   ├── config.py         # 환경변수 설정
│   ├── auth.py           # Supabase 인증
│   ├── worker.py         # 백그라운드 작업 처리
│   ├── routes/           # API 라우터
│   │   ├── analyze.py    # 영상 분석 요청
│   │   ├── jobs.py       # 분석 작업 상태
│   │   ├── library.py    # 분석 결과 라이브러리
│   │   ├── insights.py   # 인사이트 집계
│   │   ├── radar.py      # 레이더 차트 데이터
│   │   ├── guide.py      # 가이드 기능
│   │   ├── entities.py   # 엔티티 관리
│   │   ├── stats.py      # 통계
│   │   └── waitlist.py   # 웨이트리스트
│   ├── instagram.py      # Instagram API 연동
│   ├── tiktok.py         # TikTok API 연동
│   └── youtube.py        # YouTube API 연동
├── migrations/           # DB 마이그레이션
├── requirements.txt
├── Dockerfile
└── build.sh
```

## 코드 규칙

- FastAPI 라우터 패턴: `app/routes/` 에 도메인별 분리
- Pydantic v2 모델 사용 (타입 힌트 필수)
- 비동기 처리: `async/await` 패턴
- 환경변수: `python-dotenv` + `app/config.py` 에서 관리

## 주요 의존성

- `fastapi` + `uvicorn` — API 서버
- `supabase` — DB + Auth
- `boto3` — Cloudflare R2 (S3 호환)
- `google-genai` — Gemini API
- `opencv-python-headless` + `scenedetect` — 영상 처리
- `httpx` — 비동기 HTTP 클라이언트

## 배포

- `Dockerfile` / `Dockerfile.cloudrun` 사용
- `cloudbuild.yaml` 기반 CI/CD
- 리전: `asia-northeast3` (서울)
- 상세: 루트 `DEPLOY.md` 참조

## 주의사항

- `core/` 모듈을 import해서 사용 — `core/` 수정 시 backend 영향 확인
- 영상 분석은 `worker.py`에서 백그라운드 실행 (동기 API 아님)
- R2 업로드/다운로드 에러 시 boto3 설정 확인
- Social API (instagram/tiktok/youtube)는 외부 API 의존 — rate limit 주의
