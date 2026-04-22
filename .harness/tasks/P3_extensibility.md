# R78: Phase 3 - 확장성 구조 구축

## 목적
B2B API 요구사항에 대비하여 API 버저닝, 자동 문서화, 모듈 간 의존성 분리를 통해 확장 가능한 아키텍처를 구축합니다.

## 설계
1. **API 버저닝**: `/api/v1/` 경로 도입으로 하위 호환성 보장
2. **OpenAPI 자동 생성**: Swagger UI 활성화로 API 문서 자동 동기화
3. **Orchestrator 인터페이스**: Phase별 독립 호출을 위한 REST API 제공
4. **Core 패키지 분리**: `core/` 모듈을 독립 패키지로 분리하여 재사용성 확보

## 산출물
B2B 파트너십과 외부 통합을 위한 확장 가능한 API 아키텍처

## 수용 기준 (Acceptance Criteria)

### 자동 검증 가능 (check-acceptance.sh)
- [ ] `curl http://localhost:8080/api/v1/health` 응답 성공
- [ ] `curl http://localhost:8080/docs` Swagger UI 접근 가능
- [ ] `python -c "import core; print(core.__version__)"` core 패키지 독립 임포트 성공
- [ ] `grep -r "/api/v1/" backend/app/main.py` 버저닝 라우터 등록 확인
- [ ] `ls core/dist/` wheel 패키지 빌드 산출물 존재

### AI 리뷰 검증 (ai-review.sh)
- [ ] 모든 API 엔드포인트가 `/api/v1/` prefix 적용
- [ ] OpenAPI 스키마에 Pydantic 모델 자동 반영
- [ ] orchestrator Phase별 API (`/api/v1/pipeline/stt`, `/api/v1/pipeline/classify` 등) 구현
- [ ] core 패키지가 backend 의존성 없이 독립 동작
- [ ] 기존 `/api/` 경로도 하위 호환성 유지

### 파괴 테스트 (ai-break.sh)
- [ ] 존재하지 않는 API 버전 요청 시 404 에러
- [ ] Phase별 API에 잘못된 파라미터 전달 시 422 검증 에러  
- [ ] core 패키지만 설치된 환경에서도 스키마 로드 가능
- [ ] 동시 다중 Pipeline Phase 요청 시 리소스 경합 없음

## 파일 목록

| 파일 | 신규/수정 | 설명 |
|------|----------|------|
| `backend/app/main.py` | 수정 | API v1 라우터 등록, Swagger 활성화 |
| `backend/app/routes/v1/__init__.py` | 신규 | v1 API 라우터 초기화 |
| `backend/app/routes/v1/analyze.py` | 신규 | 분석 API v1 버전 |
| `backend/app/routes/v1/pipeline.py` | 신규 | Phase별 파이프라인 실행 API |
| `backend/app/routes/v1/library.py` | 신규 | 라이브러리 API v1 버전 |
| `backend/app/routes/v1/stats.py` | 신규 | 통계 API v1 버전 |
| `core/setup.py` | 신규 | core 패키지 독립 빌드 설정 |
| `core/pyproject.toml` | 신규 | 현대적 Python 패키징 설정 |
| `core/__init__.py` | 수정 | 버전 정보 및 public API 정의 |
| `core/orchestrator.py` | 수정 | Phase별 독립 실행 메서드 추가 |
| `backend/app/services/pipeline_api.py` | 신규 | Orchestrator API 래퍼 서비스 |
| `backend/app/middleware/versioning.py` | 신규 | API 버저닝 미들웨어 |

## 문서 업데이트

| 문서 | 수정 필요 여부 | 내용 |
|------|---------------|------|
| README.md | Y | API v1 사용법, core 패키지 설치법 추가 |
| PIPELINE.md | Y | Phase별 독립 실행 API 사용법 추가 |
| ARCHITECTURE.md | Y | 모듈 의존성 다이어그램, API 계층 구조 업데이트 |
| .env.example | N | 환경변수 변경 없음 |
| API 문서 | Y | Swagger UI 링크, API v1 엔드포인트 명세 |

## 비고
- Phase 2의 타입 안전성 확보 완료 후 진행
- 기존 클라이언트와의 하위 호환성을 위해 `/api/` 경로는 `/api/v1/`으로 내부 redirect
- core 패키지 분리 시 circular import 방지를 위한 의존성 리팩토링 필요
- B2B 파트너는 `/api/v1/pipeline/` 엔드포인트를 통해 개별 Phase 실행 가능
- OpenAPI 스키마는 자동 생성하되 manual override 옵션도 제공
- 아토모스 API 연동을 위한 기반 구조 제공