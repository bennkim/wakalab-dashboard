# CRABs 개발 프로세스
> 상위 문서: [METHODOLOGY.md](./METHODOLOGY.md) | 규칙: [RULES.md](./RULES.md)

## 전체 흐름

```
주인님: 태스크 요청
    ↓
[브릿지] → task.md 작성 (수용 기준 포함) → 주인님 승인
    ↓
[코딩 에이전트(포지)] → 코드 작성
    ↓
[자동 검증 파이프라인] → 3단계 검증
    ↓
주인님: 보고서 확인 → 배포 승인
```

## 1. 태스크 작성

브릿지가 `.harness/tasks/R{번호}_{이름}.md`를 작성한다.
**수용 기준은 필수**이며, `.harness/TEMPLATE.md` 형식을 따른다.

### 수용 기준 작성 가이드

수용 기준은 3개 카테고리로 나뉜다:

#### 자동 검증 가능 (check-acceptance.sh)
스크립트가 자동 판정할 수 있는 기준. 구체적으로 작성한다.

좋은 예:
- `npm run build` 통과
- Python syntax 통과
- `any` 타입 0개
- `grep -r "하드코딩된값" src/` 결과 0건
- i18n 3개 언어 키 누락 없음

나쁜 예:
- 코드가 깔끔해야 함 (측정 불가)
- 성능이 좋아야 함 (기준 없음)

#### AI 리뷰 검증 (ai-review.sh)
AI가 diff를 보고 판정하는 기준. 비즈니스 로직, 보안, 호환성 등.

예:
- 기존 API 응답 형식 변경 없음
- 하드코딩된 시크릿 없음
- 에러 핸들링 누락 없음

#### 파괴 테스트 (ai-break.sh)
AI가 엣지케이스로 공격하는 기준.

예:
- 빈 데이터 입력 시 크래시 없음
- SQL 인젝션 불가
- 10MB 페이로드에 적절한 에러 반환

## 2. 코딩 에이전트 작업

포지가 task.md를 읽고 코드를 작성한다.
코딩 에이전트는 **검증 기준을 모른다** (격리 원칙).

## 3. 자동 검증 파이프라인

```bash
bash scripts/review.sh [task.md 경로]
```

### 3단계 검증

| 단계 | 스크립트 | 역할 | 실패 시 |
|------|---------|------|--------|
| 1 | validate.sh + check-acceptance.sh | 빌드, 구문, 수용 기준 | 코딩 에이전트 재시도 |
| 2 | ai-review.sh | 적대적 코드 리뷰 | 코딩 에이전트 재시도 |
| 3 | ai-break.sh | 엣지케이스 파괴 테스트 | 보고서에 취약점 기록 |

### 개별 실행

각 스크립트는 독립적으로 실행 가능하다:

```bash
bash scripts/check-acceptance.sh .harness/tasks/R62_auto_review_pipeline.md
bash scripts/ai-review.sh .harness/tasks/R62_auto_review_pipeline.md
bash scripts/ai-break.sh .harness/tasks/R62_auto_review_pipeline.md
bash scripts/review-report.sh
```

## 4. 보고서 확인 및 배포

보고서는 자동 생성되어 `.harness/review-report-*.txt`에 저장된다.
주인님이 보고서를 확인하고 배포를 승인한다.

```bash
bash scripts/deploy.sh  # 주인님 승인 후에만
```

## 재시도 정책

- 1단계 실패: 코딩 에이전트에게 에러 내용 전달, 수정 후 재실행 (최대 3회)
- 2단계 실패: AI 리뷰 결과를 코딩 에이전트에게 전달, 수정 후 재실행
- 3단계 실패: 취약점 보고서를 코딩 에이전트에게 전달, 수정 후 재실행
- 3회 실패 시: 브릿지가 직접 개입

## AI 호출 비용

- 전체 파이프라인 1회: ~$0.05~$0.10
- AI 모델: claude-opus-4-0-20250514 (품질 우선)
