# WakaLab 개발 방법론 v2.0

> 최종 업데이트: 2026-03-28
> 핵심 원칙: "AI의 창의성은 극대화하되, 시스템의 안정성은 파괴하지 않는다"

---

## 1. 아키텍처: 멀티 에이전트 오케스트레이션

```
주인님 (의사결정)
    ↓
🌉 브릿지 (CTO/설계/검증/오케스트레이터)
    ↓
🔧 포지 (코딩 에이전트 — Sonnet)
    ↓
🔍 검증 파이프라인 (3단계 자동화)
```

### 역할 분리
| 역할 | 담당 | 절대 금지 |
|------|------|-----------|
| 브릿지 | 설계, 명세서, 검증, 보고 | 코딩 직접 수행 (단순 수정 제외) |
| 포지 | 명세서 기반 코딩 | 명세서 범위 밖 수정, 검증 기준 열람 |
| 주인님 | 승인, 방향 결정 | - |

### 에이전트 관리 규칙
- 타임아웃: 일괄 **20분** (줄 수 무관)
- 1에이전트 = 1파일 원칙 (거대 작업 분리)
- 같은 파일을 2개 에이전트가 동시 수정 금지
- 완료 시 자동 보고 → 브릿지가 검증 후 커밋

---

## 2. PDCA 사이클 (개발 프로세스)

### Plan (계획)
1. 요구사항 분석
2. `.harness/tasks/R{N}_{name}.md` 명세서 작성
3. **Interface-First**: 타입/인터페이스 선언 먼저
4. **수용 기준** 3단계 (자동검증 / AI리뷰 / 파괴테스트)
5. **주인님 승인 필수** — 승인 없이 Do 진입 금지

### Do (실행)
1. 포지에게 명세서 전달
2. **스캐폴딩 기반**: 빈 함수/클래스 구조 제공 → 포지는 빈 칸만 채움
3. **원자적 편집**: 1프롬프트 = 1파일 수정
4. git commit (배포는 안 함)

### Check (검증)
1. `bash scripts/validate.sh` — 빌드/구문 체크
2. `bash scripts/check-acceptance.sh` — 수용 기준 자동 검증
3. `bash scripts/ai-review.sh` — 적대적 코드 리뷰
4. `bash scripts/ai-break.sh` — 엣지케이스 파괴 테스트
5. 주인님께 결과 보고

### Act (조치)
1. 실패 시: 에러 전달 → 포지 재시도 (최대 3회)
2. 성공 시: progress.json 업데이트
3. 교훈 기록 → METHODOLOGY.md 또는 MEMORY.md 반영
4. 배포는 **주인님 승인 후에만**

---

## 3. 하네스 엔지니어링

### 3.1 Interface-First (인터페이스 선행)

코드 요청 전에 반드시 타입/인터페이스를 먼저 정의한다.

```python
# 브릿지가 먼저 작성 (core/schemas/에 추가)
class AnalysisInput(BaseModel):
    video_url: str
    language: str = "ko"

class AnalysisResult(BaseModel):
    score: float
    diagnosis: list[DiagnosisItem]
```

```typescript
// 브릿지가 먼저 작성 (types.ts에 추가)
interface ReportData {
  id: string;
  blocks: Block[];
  summary: Summary;
}
```

→ 포지는 이 규격 안에서만 구현

### 3.2 스캐폴딩 기반 구현

빈 함수/클래스 구조를 제공하고, 포지는 `# AI_IMPLEMENT` 부분만 채운다.

```python
class RecipeBuilder:
    def __init__(self, config: BuildConfig):
        self.config = config

    def build(self, analysis: AnalysisResult) -> Recipe:
        # AI_IMPLEMENT: analysis를 기반으로 Recipe 생성
        # - blocks에서 강점/약점 추출
        # - 카테고리별 전략 매핑
        # - 출력 언어 config.language 적용
        raise NotImplementedError
```

→ 전체 파일 재작성 방지, 작업 범위 물리적 제한

### 3.3 어설션 하네스

코드 생성 즉시 실행할 최소 성공 조건:

```bash
# check-acceptance.sh 예시
python3 -c "from core.schemas.pipeline import AnalysisInput; print('OK')"
python3 -c "from analyzer.src.integrated_analyzer import *; print('OK')"
cd frontend && npx tsc --noEmit
```

---

## 4. 컨텍스트 제어

### 4.1 읽기 전용 파일 (수정 금지)

포지 명세서에 반드시 명시:

```markdown
## 수정 금지 파일 (@reference only)
- core/schemas/*.py — 스키마는 브릿지만 수정
- backend/app/config.py — 설정은 브릿지만 수정
- .harness/*.md — 프로세스 문서
```

### 4.2 프로젝트 규칙 (.harness/RULES.md)

```markdown
# 절대 규칙
1. core/schemas/ 파일은 브릿지 승인 없이 수정 금지
2. 새 파일 생성 > 기존 파일 수정 (기존 코드 보존 우선)
3. 한 번에 3개 이상 파일 수정 금지 (원자적 편집)
4. 함수 시그니처 변경 시 명세서에 반드시 명시
5. 외부 패키지 추가 시 브릿지 승인 필요
6. console.log / print 디버그 코드 커밋 금지
7. 환경변수/시크릿 하드코딩 절대 금지
```

### 4.3 원자적 편집

```
❌ "4개 파일 한꺼번에 분리해줘" → 타임아웃, 충돌
✅ "이 1개 파일만 분리해줘" × 4 → 각각 성공
```

원칙:
- 1프롬프트 = 1파일 수정 (또는 강하게 결합된 2파일까지)
- 결과 확인 후 다음 파일 진행
- 여러 에이전트 동시 투입 시 파일 겹침 없도록 분배

---

## 5. 검증 전략

### 5.1 설명 후 구현 (Explain-Before-Code)

복잡한 로직은 코드 전에 설명을 먼저 요구:

```markdown
## 명세서에 추가
포지는 코딩 전에 다음을 먼저 작성할 것:
1. 이해한 요구사항 불렛포인트 요약
2. 구현 접근 방식 (의사코드)
3. 예상 변경 파일 목록
→ 확인 후 코딩 시작
```

### 5.2 3단계 자동 검증

| 단계 | 스크립트 | 역할 | 실패 시 |
|------|---------|------|--------|
| 1 | validate.sh + check-acceptance.sh | 빌드/구문/수용기준 | 포지 재시도 |
| 2 | ai-review.sh | 적대적 코드 리뷰 | 포지 재시도 |
| 3 | ai-break.sh | 엣지케이스 파괴 | 취약점 기록 |

### 5.3 재시도 정책
- 각 단계 최대 3회 재시도
- 3회 실패 → 브릿지 직접 개입
- 전체 파이프라인 1회 비용: ~$0.05~$0.10

---

## 6. 명세서 작성 가이드

### 필수 포함 사항
1. **목적** — 왜 필요한지 1~3문장
2. **Interface/타입 정의** — 입출력 규격
3. **구현 상세** — 함수 시그니처, 파일 구조
4. **수정 금지 파일** — @reference 목록
5. **수용 기준** — 자동검증/AI리뷰/파괴테스트
6. **파일 목록** — 신규/수정 구분

### 크기 기준
- 1명세서 = 1~3파일 수정
- 500줄 이상 변경 → 명세서 분할
- 독립적 작업은 병렬 에이전트 투입 가능

---

## 7. 교훈 로그

| 날짜 | 교훈 | 적용 |
|------|------|------|
| 2026-03-20 | 명세서 없이 포지 투입 → 12번+ 재시도 | 명세서 필수 규칙 |
| 2026-03-28 | 4파일 동시 분리 → 타임아웃 | 1파일=1에이전트 원칙 |
| 2026-03-28 | 타임아웃 10분 부족 | 일괄 20분 |
| 2026-03-28 | Mediabunny API 추측 코딩 | API 문서 확인 필수 |

---

## 8. 브랜치 전략

```
main     ← 프로덕션 (배포용)
dev      ← 개발 통합
feature/ ← 기능별 작업 브랜치 (R{N}-{name})
```

- 포지 작업 → main 직접 커밋 (현재)
- R75 이후 → feature 브랜치 → dev PR → main 머지 검토

---

*이 문서는 개발 프로세스의 변경에 따라 지속 업데이트한다.*
