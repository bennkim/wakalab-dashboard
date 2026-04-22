# R76: Phase 1 - 안정성 확보

## 목적
현재 부분적이고 비일관된 에러 처리를 통일하여 시스템 안정성을 확보하고, 운영 환경에서의 예측 가능한 오류 처리를 구현합니다.

## 설계
1. **통일된 에러 응답 포맷**: 모든 API가 동일한 에러 스키마를 반환
2. **구체적 예외 처리**: bare exception을 구체적 예외 타입으로 변환
3. **환경별 설정 분리**: dev/prod 환경 설정을 명확히 분리
4. **구조화된 로깅**: JSON 형태 로그 + 민감정보 마스킹
5. **Gemini API 재시도**: 일시적 실패에 대한 자동 복구

## 산출물
안정적인 에러 처리와 로깅 시스템으로 운영 가능한 백엔드 구축

## 수용 기준 (Acceptance Criteria)

### 자동 검증 가능 (check-acceptance.sh)
- [ ] `npm run build` 프론트엔드 빌드 통과
- [ ] `python -m py_compile backend/app/**/*.py` Python 문법 오류 없음
- [ ] `grep -r "except Exception:" backend/app/` 결과가 빈 결과 (bare exception 사용 안 함)
- [ ] `grep -r "raise HTTPException" backend/app/middleware/errors.py` 결과 존재 (에러 미들웨어 구현됨)
- [ ] `.env.production` 및 `.env.dev` 파일 존재 확인

### AI 리뷰 검증 (ai-review.sh)
- [ ] 모든 API 엔드포인트가 동일한 에러 응답 포맷 사용 (`{"error": {"code": str, "message": str, "details": dict}}`)
- [ ] 로그에 API 키/토큰/민감정보가 평문 출력되지 않음
- [ ] Gemini API 호출에 재시도 로직 적용 (최대 3회, 지수 백오프)
- [ ] 환경변수 기반으로 dev/prod 모드 분기 처리

### 파괴 테스트 (ai-break.sh)
- [ ] 빈 요청 본문 전송 시 400 에러 반환 (크래시 없음)
- [ ] Gemini API 키 제거 후 502 에러 반환 (크래시 없음)  
- [ ] 존재하지 않는 엔드포인트 접근 시 404 에러 반환
- [ ] 대용량 파일 업로드 시 413 에러 반환 (메모리 누수 없음)

## 파일 목록

| 파일 | 신규/수정 | 설명 |
|------|----------|------|
| `backend/app/middleware/errors.py` | 신규 | 공통 에러 응답 포맷 미들웨어 |
| `backend/app/main.py` | 수정 | 에러 미들웨어 등록 |
| `backend/app/routes/analyze.py` | 수정 | HTTPException → 구체적 예외 + 에러 미들웨어 사용 |
| `backend/app/routes/library.py` | 수정 | 에러 처리 통일 |
| `backend/app/routes/waitlist.py` | 수정 | bare exception 제거 |
| `backend/app/routes/internal.py` | 수정 | 에러 처리 통일 |
| `core/gemini_utils.py` | 수정 | 재시도 로직 + 구조화 에러 처리 |
| `core/pipeline/p*.py` | 수정 | 로깅 JSON 포맷 + 민감정보 마스킹 |
| `backend/.env.production` | 신규 | 운영 환경 설정 |
| `backend/.env.dev` | 신규 | 개발 환경 설정 |
| `backend/app/config.py` | 수정 | 환경별 설정 로딩 로직 |
| `backend/app/logger.py` | 신규 | 구조화 로깅 설정 |

## 문서 업데이트

| 문서 | 수정 필요 여부 | 내용 |
|------|---------------|------|
| README.md | Y | 환경 설정 섹션에 .env.dev/.env.production 설명 추가 |
| PIPELINE.md | N | 코어 파이프라인 로직 변경 없음 |
| ARCHITECTURE.md | Y | 에러 처리 아키텍처 다이어그램 추가 |
| .env.example | Y | 새 환경변수 추가 (LOG_LEVEL, ENVIRONMENT) |
| API 문서 | Y | 표준화된 에러 응답 포맷 문서화 |

## 비고
- Phase 0의 보안 패치 완료 후 진행 가능
- Gemini API 재시도 로직은 토큰 한도를 고려하여 백오프 구현
- 로그 마스킹은 성능 영향을 최소화하는 정규식 기반 구현
- dev/prod 환경 분리로 디버깅 모드와 운영 모드 명확히 구분