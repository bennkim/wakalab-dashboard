# R74: 기술부채 정리 (Phase 2-3)

## 목표
코드 레벨 기술부채 해소 — 거대 파일 분리, 중복 제거, 타입 안전성, 테스트, DB 스키마 정리

---

## Task 1: 거대 파일 분리 (Phase 2)

### T1-1: analyzer/src/integrated_analyzer.py (1,548줄 → 4파일)
**현재**: 분류, 분석, 진단이 한 파일에 혼재

**분리 구조:**
```
analyzer/src/
├── integrated_analyzer.py    → 오케스트레이터만 (~200줄)
├── classifier.py             → 분류 로직 (~400줄)
├── content_analyzer.py       → 콘텐츠 분석 (~500줄)
└── diagnosis.py              → 진단 엔진 (~450줄)
```

**규칙:**
- 기존 public API(함수 시그니처, 클래스명) 유지 — import 경로만 변경
- `integrated_analyzer.py`에서 re-export하여 외부 호출 코드 호환 유지
  ```python
  # integrated_analyzer.py (리팩토링 후)
  from analyzer.src.classifier import classify_content
  from analyzer.src.content_analyzer import analyze_content
  from analyzer.src.diagnosis import run_diagnosis
  ```
- 각 파일 최대 500줄

### T1-2: analyzer/src/video_analyzer.py (1,283줄 → 3파일)
**분리 구조:**
```
analyzer/src/
├── video_analyzer.py         → 메인 분석 오케스트레이터 (~300줄)
├── frame_extractor.py        → 프레임 추출/처리 (~500줄)
└── video_metrics.py          → 메트릭 계산 로직 (~480줄)
```

### T1-3: analyzer/src/recipe_builder.py (981줄 → 2파일)
**분리 구조:**
```
analyzer/src/
├── recipe_builder.py         → 레시피 조합 로직 (~500줄)
└── recipe_templates.py       → 템플릿/상수 정의 (~480줄)
```

### T1-4: analyzer/main.py (973줄 → 2파일)
**분리 구조:**
```
analyzer/
├── main.py                   → CLI 엔트리포인트 + 라우팅 (~300줄)
└── src/pipeline_runner.py    → 파이프라인 실행 로직 (~670줄)
```

**수용 기준:**
- [ ] 각 파일 500줄 이내
- [ ] 기존 import 경로 호환 유지 (re-export)
- [ ] `python -c "from analyzer.src.integrated_analyzer import *"` 정상 동작
- [ ] 백엔드 서버 기동 정상 (`uvicorn backend.app.main:app`)

---

## Task 2: Gemini 클라이언트 중복 제거 (Phase 2)

**현재 문제:**
- `core/gemini_utils.py` + `analyzer/src/gemini_client.py` — 동일 로직 중복
- API 키 로드, 클라이언트 초기화, 에러 핸들링 각각 구현

**수정:**
- `core/gemini_utils.py`를 단일 진입점으로 통합
- `analyzer/src/gemini_client.py` 삭제 → `core/gemini_utils`에서 import
- 공통 인터페이스:
  ```python
  # core/gemini_utils.py
  def get_gemini_client(model: str = "gemini-2.5-flash") -> genai.Client:
      """환경변수에서 API 키 로드 후 클라이언트 반환"""
      ...
  
  def call_gemini(
      prompt: str,
      *,
      model: str = "gemini-2.5-flash",
      response_schema: dict | None = None,
      video_uri: str | None = None,
      max_retries: int = 3,
  ) -> str:
      """공통 Gemini 호출 + 재시도 + 에러 핸들링"""
      ...
  ```

**수용 기준:**
- [ ] `analyzer/src/gemini_client.py` 삭제됨
- [ ] analyzer 내 모든 Gemini 호출이 `core/gemini_utils`를 사용
- [ ] 기존 동작 동일 (프롬프트 결과 변화 없음)

---

## Task 3: dict 직접 접근 → Pydantic 모델 전환 (Phase 2)

**대상:** `core/pipeline/p12_build.py` 6곳

**현재 문제:**
```python
# 런타임 KeyError 위험
if isinstance(vf, dict):
    style_distribution: dict[str, float] = {}
```

**수정 방향:**
- `core/schemas/pipeline.py`에 이미 정의된 Pydantic 모델 활용
- dict로 넘어오는 데이터를 함수 입구에서 모델로 파싱
  ```python
  from core.schemas.pipeline import BuildInput  # 기존 또는 신규
  
  def build_recipe(data: dict) -> Recipe:
      parsed = BuildInput.model_validate(data)  # 여기서 검증
      ...
  ```

**수용 기준:**
- [ ] p12_build.py 내 `isinstance(x, dict)` 패턴 제거
- [ ] Pydantic 모델로 입력 검증
- [ ] 기존 파이프라인 정상 동작

---

## Task 4: routes/ 에러 처리 공통화 (Phase 3)

**현재 문제:** 각 route 파일마다 동일한 try-except 패턴 반복

**수정:**
```python
# backend/app/middleware/error_handler.py (신규)
from fastapi import Request
from fastapi.responses import JSONResponse

async def global_error_handler(request: Request, call_next):
    try:
        return await call_next(request)
    except HTTPException:
        raise  # FastAPI 기본 처리
    except ValidationError as e:
        return JSONResponse(status_code=422, content={"error": str(e)})
    except Exception as e:
        logger.error(f"Unhandled: {e}", exc_info=True)
        return JSONResponse(status_code=500, content={"error": "Internal server error"})
```

- `backend/app/main.py`에 미들웨어 등록
- 각 route에서 중복 try-except 제거

**수용 기준:**
- [ ] `backend/app/middleware/error_handler.py` 생성
- [ ] main.py에 미들웨어 등록
- [ ] route 파일들의 중복 try-except 최소 5곳 이상 제거
- [ ] API 에러 응답 포맷 통일 (`{"error": "...", "detail": "..."}`)

---

## Task 5: core/ 테스트 작성 (Phase 3)

**대상:** 핵심 파이프라인 로직

**테스트 구조:**
```
core/tests/
├── __init__.py
├── test_orchestrator.py      → 파이프라인 실행 흐름
├── test_p01_stt.py           → STT 입출력
├── test_p12_build.py         → 레시피 빌드 로직
├── test_gemini_utils.py      → Gemini 클라이언트 (mock)
└── conftest.py               → 공통 fixture
```

**규칙:**
- Gemini API 호출은 반드시 mock 처리
- 각 테스트 파일 최소 3개 테스트 케이스
- `pytest core/tests/` 로 실행 가능

**수용 기준:**
- [ ] 최소 5개 테스트 파일
- [ ] 최소 15개 테스트 케이스
- [ ] `pytest core/tests/ -v` 전체 통과
- [ ] 외부 API 호출 없음 (전부 mock)

---

## Task 6: DB 스키마 정리 (Phase 3)

**확인 필요:**
1. `user_profiles` 테이블에 `preferred_language` 컬럼 존재 여부
2. `jobs` 테이블에 `language` 컬럼 존재 여부

**수정:**
- 누락된 컬럼 있으면 Supabase migration SQL 작성
- `backend/app/routes/` 에서 참조하는 컬럼과 실제 스키마 일치시키기

**수용 기준:**
- [ ] Supabase 스키마와 코드 참조 100% 일치
- [ ] migration SQL 파일 생성 (`backend/migrations/R74_language_schema.sql`)
- [ ] 실행은 하지 않음 (주인님 확인 후 실행)

---

## 전체 수용 기준
- [ ] 백엔드 서버 정상 기동
- [ ] 프론트엔드 빌드 에러 없음
- [ ] 기존 기능 동작 변화 없음
- [ ] git commit (배포는 하지 않음)

## 예상 공수
- Task 1 (파일 분리): 3~4시간
- Task 2 (Gemini 통합): 1시간
- Task 3 (Pydantic 전환): 1~2시간
- Task 4 (에러 미들웨어): 1~2시간
- Task 5 (테스트): 2~3시간
- Task 6 (DB 스키마): 1시간
- **총: 9~13시간**
