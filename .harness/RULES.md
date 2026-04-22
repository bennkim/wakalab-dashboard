# WakaLab 프로젝트 규칙 (Project Constitution)

> 모든 에이전트(포지 포함)는 이 규칙을 반드시 준수한다.
> 브릿지만 이 파일을 수정할 수 있다.

## 수정 금지 파일 (@reference only)
- `core/schemas/*.py` — 스키마는 브릿지만 수정
- `backend/app/config.py` — 설정은 브릿지만 수정
- `.harness/*.md` — 프로세스/방법론 문서
- `frontend/src/locales/*.json` — i18n 파일 (브릿지/주인님만)

## 문서 동기화 규칙 (Documentation as Code)
1. **코드 변경 = 문서 변경**: API, 스키마, 파이프라인 수정 시 관련 문서 동시 업데이트 필수
2. **포지 명세서에 반드시 포함**: "관련 문서 업데이트 목록" 항목
3. **수용 기준에 문서 포함**: 문서 미갱신 시 Check 단계 실패 처리
4. **대상 문서**: README.md, PIPELINE.md, ARCHITECTURE.md, API 문서, .env.example, DB ERD
5. **주기 점검**: R 5회마다 전체 문서-코드 정합성 검토 (브릿지 담당)

## 코딩 규칙
1. **원자적 편집**: 한 번에 3개 이상 파일 수정 금지
2. **새 파일 우선**: 기존 파일 수정보다 새 파일 생성 우선
3. **함수 시그니처 변경**: 명세서에 반드시 사전 명시
4. **외부 패키지 추가**: 브릿지 승인 필요
5. **디버그 코드 금지**: console.log / print 커밋 금지
6. **시크릿 금지**: 환경변수/API키 하드코딩 절대 금지
7. **any 타입 금지**: TypeScript에서 any 사용 금지 (unknown 또는 구체 타입)
8. **bare except 금지**: Python에서 `except Exception` 대신 구체적 예외 사용

## 네이밍
- 서비스명: **WakaLab** (코드/인프라는 wakain 유지)
- 커밋 메시지: `R{N}: {설명}` 또는 `fix: {설명}` / `feat: {설명}`
- 브랜치: `feature/R{N}-{name}`

## 배포
- **배포는 주인님 승인 후에만** — 무단 배포 절대 금지
- dev 환경은 자유 배포 가능
