---
paths:
  - "backend/**"
---
- FastAPI 기반. async 핸들러 사용
- 인증: Supabase JWT
- Rate limiting: limiter.py 참조
- 새 엔드포인트는 routes/ 디렉토리에 라우터로 분리
- 환경변수: config.py에서 관리, 하드코딩 금지
