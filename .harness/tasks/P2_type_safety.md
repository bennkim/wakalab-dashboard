# R77: Phase 2 - 타입 안전성 강화

## 목적
프론트엔드-백엔드 간 타입 불일치를 해결하고, DB 스키마와 코드 간 정합성을 확보하여 런타임 오류를 사전에 방지합니다.

## 설계
1. **프론트엔드 타입 완성**: `frontend/src/types/recipe.ts`를 백엔드 스키마와 정확히 동기화
2. **DB Migration 보완**: 누락된 테이블/컬럼 추가 (analysis_blocks, brands, channels 등)
3. **Pydantic 모델 확장**: 현재 미흡한 데이터 검증 로직 보완
4. **API 응답 스키마**: 일관된 API 계약 정의 및 검증

## 산출물
타입 안전성이 보장된 프론트-백 통신 및 데이터 검증 시스템

## 수용 기준 (Acceptance Criteria)

### 자동 검증 가능 (check-acceptance.sh)
- [ ] `npm run type-check` TypeScript 타입 검사 통과
- [ ] `python -c "from core.schemas import *; print('OK')"` 스키마 임포트 성공
- [ ] `grep -r "any\|unknown" frontend/src/types/` 결과가 빈 결과 (any 타입 미사용)
- [ ] `alembic check` DB 마이그레이션 정합성 확인
- [ ] `python -m pytest tests/test_schemas.py -v` 스키마 검증 테스트 통과

### AI 리뷰 검증 (ai-review.sh)
- [ ] `frontend/src/types/recipe.ts` 인터페이스가 `core/schemas/recipe.py` RecipeJSON과 100% 일치
- [ ] API 응답 타입이 실제 응답 데이터와 일치 (analyze, library, stats 라우터)
- [ ] Pydantic 모델에 필수 field validation 규칙 적용
- [ ] DB 테이블과 Pydantic 모델 간 컬럼 타입 일치성 확인

### 파괴 테스트 (ai-break.sh)
- [ ] 잘못된 타입의 JSON 전송 시 422 Validation Error 반환
- [ ] 필수 필드 누락된 요청 시 구체적 오류 메시지 제공
- [ ] 프론트엔드에서 undefined 값 처리 시 타입 에러 없음
- [ ] enum 값 범위 초과 시 적절한 검증 실패 처리

## 파일 목록

| 파일 | 신규/수정 | 설명 |
|------|----------|------|
| `frontend/src/types/recipe.ts` | 수정 | 백엔드 RecipeJSON과 정확히 동기화 |
| `frontend/src/types/api.ts` | 신규 | 공통 API 응답 타입 정의 |
| `core/schemas/brands.py` | 신규 | Brand 엔티티 Pydantic 모델 |
| `core/schemas/channels.py` | 신규 | Channel 설정 Pydantic 모델 |
| `core/schemas/content_dna.py` | 신규 | ContentDNA 분석 결과 모델 |
| `backend/alembic/versions/003_add_missing_tables.py` | 신규 | analysis_blocks, brands, channels 테이블 추가 |
| `backend/app/models/brands.py` | 신규 | SQLAlchemy Brand 모델 |
| `backend/app/models/channels.py` | 신규 | SQLAlchemy Channel 모델 |
| `backend/app/routes/analyze.py` | 수정 | 응답 타입 어노테이션 추가 |
| `backend/app/routes/library.py` | 수정 | Pydantic 응답 모델 적용 |
| `backend/app/routes/stats.py` | 수정 | 통계 API 응답 타입 정의 |
| `tests/test_schemas.py` | 신규 | 스키마 검증 테스트 케이스 |
| `tests/test_type_consistency.py` | 신규 | 프론트-백 타입 일치성 테스트 |

## 문서 업데이트

| 문서 | 수정 필요 여부 | 내용 |
|------|---------------|------|
| README.md | N | 타입 관련 변경사항 없음 |
| PIPELINE.md | Y | 새로운 Pydantic 스키마 참조 업데이트 |
| ARCHITECTURE.md | Y | 타입 안전성 레이어 다이어그램 추가 |
| .env.example | N | 환경변수 변경 없음 |
| API 문서 | Y | 새로운 API 응답 스키마 문서화 |

## 비고
- Phase 1의 안정성 확보 완료 후 진행
- DB 마이그레이션은 기존 데이터와 호환성 유지하며 점진적 적용
- 프론트엔드 타입 수정 시 기존 컴포넌트에서 사용 중인 속성명 확인 필요
- Pydantic v2 문법 사용하여 성능 및 검증 기능 활용
- 타입 불일치 발견 시 백엔드 스키마를 단일 진실 소스(Single Source of Truth)로 취급