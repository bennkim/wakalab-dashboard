# R79: Phase 4 - 성능 최적화 및 모니터링

## 목적
영상 처리 성능을 개선하고, 운영 환경에서의 시스템 모니터링 및 품질 보증을 위한 테스트 커버리지를 확보합니다.

## 설계
1. **영상 전처리 서비스 분리**: CPU 집약적 작업을 별도 서비스로 분리
2. **중복 분석 방지**: 동일 영상에 대한 캐싱 메커니즘 구현
3. **운영 모니터링**: Sentry 연동으로 실시간 오류 추적 및 성능 지표 수집
4. **테스트 확충**: core 모듈 테스트 케이스 15개 이상 추가

## 산출물
확장 가능하고 모니터링되는 고성능 영상 분석 시스템

## 수용 기준 (Acceptance Criteria)

### 자동 검증 가능 (check-acceptance.sh)
- [ ] `python -m pytest tests/ -v --cov=core --cov-report=term` 테스트 커버리지 70% 이상
- [ ] `docker ps | grep video-preprocessor` 전처리 서비스 컨테이너 실행 중
- [ ] `redis-cli get "video:hash:abc123"` 캐시 저장/조회 성공
- [ ] `curl -f http://localhost:8080/api/v1/health` 헬스체크 응답 200ms 이내
- [ ] `ls tests/core/` 디렉토리에 15개 이상 테스트 파일 존재

### AI 리뷰 검증 (ai-review.sh)
- [ ] 영상 업로드 시 SHA-256 해시 계산 및 중복 검사 로직 동작
- [ ] 전처리 서비스가 메인 API 서버와 독립적으로 배포 가능
- [ ] Sentry에 의미 있는 컨텍스트 정보 전송 (user_id, video_id, pipeline_stage)
- [ ] Redis 캐시 만료 시간 설정 (24시간) 및 메모리 사용량 제한
- [ ] 테스트 케이스가 실제 비즈니스 로직의 주요 경로 커버

### 파괴 테스트 (ai-break.sh)
- [ ] 전처리 서비스 다운 시 graceful fallback 동작
- [ ] Redis 서버 연결 실패 시에도 분석 진행 (캐시 없이)
- [ ] 동시 100개 요청 시 메모리 누수 없음 (load test)
- [ ] 대용량 영상(500MB+) 처리 시 timeout 없이 완료

## 파일 목록

| 파일 | 신규/수정 | 설명 |
|------|----------|------|
| `services/video-preprocessor/Dockerfile` | 신규 | 영상 전처리 독립 서비스 |
| `services/video-preprocessor/main.py` | 신규 | 전처리 FastAPI 서버 |
| `services/video-preprocessor/requirements.txt` | 신규 | 전처리 서비스 의존성 |
| `backend/app/services/cache.py` | 신규 | Redis 캐시 추상화 레이어 |
| `backend/app/services/video_hash.py` | 신규 | 영상 해시 계산 유틸리티 |
| `backend/app/config.py` | 수정 | Redis, Sentry 설정 추가 |
| `backend/app/main.py` | 수정 | Sentry SDK 초기화 |
| `backend/app/routes/analyze.py` | 수정 | 중복 영상 검사 로직 추가 |
| `core/pipeline/p02_scan.py` | 수정 | 전처리 서비스 API 호출 |
| `tests/core/test_pipeline.py` | 신규 | 파이프라인 단위 테스트 |
| `tests/core/test_orchestrator.py` | 신규 | 오케스트레이터 테스트 |
| `tests/core/test_schemas.py` | 신규 | 스키마 검증 테스트 |
| `tests/integration/test_cache.py` | 신규 | 캐시 통합 테스트 |
| `tests/performance/test_load.py` | 신규 | 부하 테스트 스크립트 |
| `docker-compose.yml` | 수정 | Redis, video-preprocessor 서비스 추가 |
| `backend/requirements.txt` | 수정 | sentry-sdk, redis 의존성 추가 |

## 문서 업데이트

| 문서 | 수정 필요 여부 | 내용 |
|------|---------------|------|
| README.md | Y | 서비스 아키텍처, Redis 설정 가이드 추가 |
| PIPELINE.md | Y | 전처리 서비스 연동 플로우 다이어그램 |
| ARCHITECTURE.md | Y | 마이크로서비스 구조, 캐싱 전략 문서화 |
| .env.example | Y | REDIS_URL, SENTRY_DSN 환경변수 예시 추가 |
| API 문서 | Y | 성능 최적화 관련 헤더, 캐시 정책 문서화 |

## 비고
- Phase 3의 확장성 구조 완료 후 진행
- Redis 캐시는 메모리 사용량을 고려하여 LRU 정책 적용
- 전처리 서비스는 CPU 코어 수에 따른 auto-scaling 지원
- Sentry 알람은 에러율 5% 초과 시 Slack 연동
- 테스트 실행 시간은 전체 5분 이내로 제한하여 CI/CD 효율성 확보
- 부하 테스트는 실제 운영 부하의 2배 수준으로 설정