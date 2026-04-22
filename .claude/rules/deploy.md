---
paths:
  - "scripts/**"
  - "Dockerfile*"
---
- 배포 전 반드시 주인님 승인 필요
- 프론트: CF Pages `wakalab-app` 프로젝트명 (wakain 절대 금지)
- 백엔드: Cloud Run asia-northeast3
- 통합 배포: bash scripts/deploy.sh <버전>
- GCP project: bridge-487513
