# R62: 3중 에이전트 자동 검증 파이프라인 구축

## 목적
포지(코딩 에이전트)의 결과물을 자동으로 검증하는 에이전트 파이프라인을 구축한다.
브릿지가 매번 수동으로 코드를 리뷰하는 병목을 해소하고,
검증의 질과 일관성을 높인다.

## 설계 원칙
1. **에이전트 간 격리**: 코딩 에이전트는 검증 기준을 모름, 검증 에이전트는 코드를 수정 못함
2. **사람 개입 2곳만**: 시작(태스크+수용 기준 승인) + 끝(보고서 보고 배포 승인)
3. **자동 재시도**: 검증 실패 시 코딩 에이전트에게 자동 재지시 (최대 3회)
4. **리뷰는 유지**: 자동화는 리뷰를 "없애는" 것이 아니라 "더 잘하는" 것

## 전체 파이프라인

```
주인님: 태스크 요청
    ↓
[브릿지] → task.md 작성 (수용 기준 포함) → 주인님 승인
    ↓
[코딩 에이전트] → 코드 작성
    ↓
[1단계: 결정론적 검증] → validate.sh + check-acceptance.sh
    ↓ (실패 → 코딩 에이전트 재시도, 최대 3회)
[2단계: AI 적대적 리뷰] → 별도 AI가 수용 기준 기반 판정
    ↓ (실패 → 코딩 에이전트 재시도)
[3단계: 파괴 테스트] → 또 다른 AI가 엣지케이스 공격
    ↓
[보고 에이전트] → 결과 종합 → 주인님께 전달
    ↓
주인님: 배포 승인
```

## 산출물

### 1. `scripts/check-acceptance.sh` — 수용 기준 자동 검증기
task.md의 수용 기준을 파싱하여 자동 검증 가능한 항목 체크.

검증 가능한 항목 예시:
- `npm run build` 통과
- Python syntax 통과  
- 특정 파일에 특정 패턴 존재/부재 (grep 기반)
- i18n 키 3개 언어 누락 체크
- API 엔드포인트 응답 200 (curl 스모크)
- TypeScript any 타입 0개
- 새 의존성 추가 여부 감지

### 2. `scripts/ai-review.sh` — AI 적대적 리뷰 스크립트
- 변경된 파일 목록 + diff를 추출
- task.md의 수용 기준과 함께 Sonnet에게 전달
- 수용 기준별 pass/fail 판정 + 이유 출력
- 보안 취약점, 하드코딩, 기존 호환성 체크
- 출력: JSON 형태 리뷰 결과

### 3. `scripts/ai-break.sh` — 파괴 테스트 스크립트
- 변경된 API 엔드포인트 자동 탐지
- 엣지케이스 입력 생성 (빈 값, 초대형 값, 특수문자, null)
- 프론트엔드: 비정상 데이터 렌더링 체크 (claim 0건, 빈 배열 등)
- 출력: 취약점 리포트 (발견 건수 + 상세)

### 4. `scripts/review.sh` — 통합 오케스트레이터
3단계를 순서대로 실행하고 결과를 종합하는 메인 스크립트.

```bash
#!/bin/bash
# 1단계
bash scripts/validate.sh && bash scripts/check-acceptance.sh
# 2단계
bash scripts/ai-review.sh
# 3단계
bash scripts/ai-break.sh
# 종합 보고
bash scripts/review-report.sh
```

### 5. `scripts/review-report.sh` — 보고서 생성
3단계 결과를 종합하여 사람이 읽기 좋은 보고서 생성.

```
═══════════════════════════════════
  R62 검증 보고서
═══════════════════════════════════
[1단계] 결정론적 검증: ✅ 통과 (7/7)
[2단계] AI 적대적 리뷰: ✅ 통과 (수용기준 5/5)
[3단계] 파괴 테스트:    ✅ 통과 (취약점 0건)
═══════════════════════════════════
→ 배포 가능
```

### 6. `.harness/PROCESS.md` — 프로세스 문서 업데이트
수용 기준 작성 가이드 + 자동 검증 파이프라인 사용법 문서화.

### 7. `.harness/TEMPLATE.md` — 태스크 템플릿 업데이트
수용 기준 섹션 필수화.

```markdown
## 수용 기준 (Acceptance Criteria)
> 이 기준만 통과하면 코드 리뷰 없이 승인 가능

### 자동 검증 가능 (check-acceptance.sh)
- [ ] npm run build 통과
- [ ] (구체적 grep/테스트 기준)

### AI 리뷰 검증 (ai-review.sh)  
- [ ] (비즈니스 로직 기준)
- [ ] (보안 기준)

### 파괴 테스트 (ai-break.sh)
- [ ] 빈 데이터 입력 시 크래시 없음
- [ ] (도메인별 엣지케이스)
```

## 수용 기준

### 자동 검증 가능
- [ ] `scripts/check-acceptance.sh` 가 task.md 파일을 파싱하여 체크리스트 항목을 자동 검증
- [ ] `scripts/ai-review.sh` 가 diff + 수용기준을 AI에게 전달하고 pass/fail JSON 반환
- [ ] `scripts/ai-break.sh` 가 변경된 API에 엣지케이스 테스트 실행
- [ ] `scripts/review.sh` 가 3단계 순서대로 실행하고 종합 보고서 출력
- [ ] 기존 `scripts/validate.sh`는 그대로 유지 (1단계에 포함)

### AI 리뷰 검증
- [ ] 각 스크립트가 독립적으로 실행 가능 (다른 스크립트 의존 없음)
- [ ] AI 호출 실패 시 graceful fallback (에러 메시지 + 수동 리뷰 권고)
- [ ] 비용: 전체 파이프라인 1회 실행 시 $0.10 이하

### 파괴 테스트
- [ ] 스크립트 자체가 프로덕션에 영향 없음 (읽기 전용 or 로컬 테스트)
- [ ] 빈 task.md, 수용 기준 0개인 task.md에서도 크래시 없음

## 파일 목록

| 파일 | 신규/수정 | 설명 |
|------|----------|------|
| `scripts/check-acceptance.sh` | 신규 | 수용 기준 자동 검증 |
| `scripts/ai-review.sh` | 신규 | AI 적대적 리뷰 |
| `scripts/ai-break.sh` | 신규 | 파괴 테스트 |
| `scripts/review.sh` | 신규 | 통합 오케스트레이터 |
| `scripts/review-report.sh` | 신규 | 보고서 생성 |
| `scripts/validate.sh` | 유지 | 기존 빌드/린트 검증 |
| `.harness/PROCESS.md` | 신규 | 프로세스 문서 |
| `.harness/TEMPLATE.md` | 신규 | 태스크 템플릿 |

## 비고
- AI 호출에 `claude` CLI 또는 OpenClaw `sessions_spawn` 활용
- 코딩 에이전트(Opus) ≠ 리뷰 에이전트(Opus) ≠ 파괴 에이전트(Opus) — 동일 모델, 컨텍스트 격리
- 검증 품질이 목적이므로 전 에이전트 Opus 사용. 비용보다 품질 우선.
- 이 파이프라인 자체가 R63 이후 모든 라운드에 적용됨
