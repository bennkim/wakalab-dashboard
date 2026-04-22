---
description: WakaLab 배포 실행
argument-hint: "<version-number>"
allowed-tools: [Bash, Read]
user-invocable: true
---
WakaLab v$ARGUMENTS 배포를 실행합니다.

## 절차
1. `cd frontend && npm run build` — 프론트 빌드 확인
2. Python 구문 체크 — `python3 -c "import ast, pathlib; ..."`
3. `bash scripts/deploy.sh v$ARGUMENTS` — 통합 배포 실행
4. 배포 결과 확인 후 요약 출력

## 주의
- 배포 전 주인님 승인이 있었는지 확인
- 프론트 CF Pages 프로젝트명: `wakalab-app` (wakain 절대 금지)
- 백엔드: Cloud Run asia-northeast3
