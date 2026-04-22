# R39: 전체 코드 리뷰 + 리팩토링 명세서

> 작성일: 2026-03-16 | 리뷰어: WakaLab Code Reviewer

---

## 1. 파일별 줄 수 + 문제점 테이블

### 1.1 프론트엔드 (`frontend/src/`) — 총 23,683줄

#### 300줄 이상 대형 파일 (분할 대상)

| 파일 | 줄 수 | 문제점 |
|------|--------|--------|
| `pages/ComparePage.tsx` | 831 | **최대 파일.** 비교 로직 + UI 모두 한 파일. 분할 필수 |
| `lib/api.ts` | 821 | API 호출 함수 나열. 도메인별 분리 필요 |
| `pages/ReportPage_v2.tsx` | 764 | Report_v1 컴포넌트에 의존. `any` 타입 2곳 |
| `pages/AnalyzePage.tsx` | 642 | 분석 플로우 + 업로드 + 상태관리 혼재 |
| `types/index.ts` | 629 | 전체 타입 한 파일. 도메인별 분리 필요 |
| `Report_v1/PersuasionStructure.tsx` | 474 | `any` 다수 사용 (6곳). i18n 미적용 |
| `lib/recipe-utils.ts` | 468 | 유틸 함수 묶음. 분할 가능 |
| `Report_v1/AppealAnalysis.tsx` | 428 | i18n 미적용, 하드코딩 한국어 |
| `Report/SceneCards.tsx` | 400 | 복잡한 씬 렌더링 로직 |
| `pages/admin/AdminUsersPage.tsx` | 393 | 관리자 전용. 분리 우선순위 낮음 |
| `Report/UnifiedTimeline.tsx` | 392 | 타임라인 UI. 적정 수준 |
| `pages/LibraryPage.tsx` | 380 | `any` 타입 사용 (filter/map) |
| `Report/VideoSummaryCard.tsx` | 355 | 한국어 주석 잔존 |
| `Report/tabs/TabRecipe.tsx` | 345 | 적정 수준 |
| `pages/RadarPage.tsx` | 309 | 적정 수준 |
| `Report_v1/DiagnosisTab.tsx` | 308 | i18n 미적용. 하드코딩 한국어 8곳 |
| `Report_v1/ScriptBreakdown.tsx` | 305 | i18n 미적용. 하드코딩 한국어 14곳 |

#### Report_v1 폴더 분석 (삭제 가능 여부)

| 항목 | 상태 |
|------|------|
| Report_v1/ 총 파일 수 | 23개 컴포넌트, 4,222줄 |
| i18n 적용 | ❌ 전혀 미적용 (useTranslation 0) |
| 하드코딩 한국어 | 18개 파일에 총 85+곳 |
| 의존하는 페이지 | `DemoReportPage.tsx` (6개 컴포넌트), `ReportPage_v2.tsx` (6개 컴포넌트) |
| App.tsx 라우팅 | `/demo` → `DemoReportPage` |
| **결론** | ⚠️ **즉시 삭제 불가.** DemoReportPage + ReportPage_v2가 의존. DemoReportPage를 Report(v2) 기반으로 마이그레이션 후 삭제 가능 |

#### TypeScript `any` 사용처

| 파일 | 위치 | 내용 |
|------|------|------|
| `Report_v1/PersuasionStructure.tsx` | L34,65,67,74-77 | `recipeSceneCards: any[]`, 다수 콜백 |
| `Report_v1/VideoStructure.tsx` | L97 | `.map((a: any) => ...)` |
| `pages/ReportPage_v2.tsx` | L582,589 | `hasArtDirection(art: any)`, `art: any` |
| `pages/GuideReportPage.tsx` | L161 | `catch (e: any)` |
| `pages/LibraryPage.tsx` | L344 | `.filter((s: any) => ...)` |

#### i18n 적용 현황

- **Report/** (v2): ✅ 전 컴포넌트에 `useTranslation` 적용 (31개 파일)
- **Report_v1/**: ❌ 전혀 미적용 (23개 파일, 하드코딩 한국어 85+곳)
- **Landing/**: ✅ 적용됨
- **pages/**: ✅ 대부분 적용됨

---

### 1.2 백엔드 (`backend/app/`) — 총 5,775줄

#### 500줄 이상 대형 파일 (분할 대상)

| 파일 | 줄 수 | 문제점 |
|------|--------|--------|
| `services/compare.py` | 1,070 | **최대 파일.** 17개 함수 혼재. DB조회 + Gemini호출 + JSON파싱 + 저장 모두 한 파일 |
| `routes/radar.py` | 1,010 | 30개 함수/클래스. 채널 CRUD + 피드 + 수집 + 검색 + 트렌딩 모두 한 파일 |

#### 에러 핸들링 현황

| 파일 | try/except 수 | 상태 |
|------|---------------|------|
| `routes/radar.py` | 65 | ✅ 충분 |
| `services/compare.py` | 20 | ⚠️ Gemini API 호출부 에러 핸들링은 있으나, 개별 비교 항목 실패 시 부분 결과 반환 미지원 |
| `worker.py` | — | ⚠️ 워커 에러 시 재시도 로직 부재 |
| `services/compare_worker.py` | — | ⚠️ 비동기 작업 실패 시 상태 업데이트 누락 가능 |

#### 중복 코드

| 중복 패턴 | 위치 | 설명 |
|-----------|------|------|
| `_get_gemini()` / `_get_gemini_client()` | `services/compare.py:15`, `services/guide_worker.py:23` | `core/gemini_utils.make_client()` 와 중복. 3곳에서 각각 Gemini Client 생성 |
| Supabase 클라이언트 초기화 | 여러 서비스 파일 | `_supabase()` 패턴 반복 |

#### `compare.py` 구조 분석

현재 1,070줄 단일 파일에 다음 기능이 혼재:
1. **DB 조회** (4개 함수): `resolve_result_ids`, `fetch_content_dna_rows`, `fetch_recipe_claims`, `_get_content_dna_value`
2. **구조 비교** (3개 함수): `build_structure_comparison`, `build_structure_comparison_v2`, `build_appeal_comparison`
3. **Gemini AI** (3개 함수): `match_claims_via_gemini`, `generate_coaching_via_gemini`, `generate_cross_insights`
4. **유틸** (4개 함수): `_safe_float`, `_determine_winner`, `_extract_value`, `_parse_gemini_json`
5. **레시피 추출** (2개 함수): `extract_recipe_summary`, `_extract_script_text`
6. **저장** (1개 함수): `save_comparison_report`

---

### 1.3 파이프라인 (`core/pipeline/`) — 총 6,053줄

| 파일 | 줄 수 | 역할 | API 호출 | 에러 핸들링 | 로깅 |
|------|--------|------|----------|-------------|------|
| `p01_stt.py` | 319 | 음성→텍스트 변환 (Whisper/Gemini) | ✅ Gemini | ✅ 14 try/except | ✅ 7 |
| `p02_scan.py` | 133 | 영상 메타데이터 스캔 (ffprobe) | ❌ 로컬 | ⚠️ 4 | ⚠️ 3 |
| `p03_extract.py` | 233 | 프레임 추출 + 정량 분석 | ❌ 로컬 | ⚠️ 2 | ✅ 6 |
| `p04_classify.py` | 248 | 프레임 정성 분류 (Gemini) | ✅ Gemini | ✅ 6 | ✅ 10 |
| `p05_temporal.py` | 224 | 시간축 분석 (어텐션 곡선) | ❌ 로컬 | ❌ 0 | ⚠️ 3 |
| `p06_scene.py` | 124 | 씬별 집계 | ❌ 로컬 | ❌ 0 | ⚠️ 3 |
| `p07_product.py` | 184 | 제품 정보 추출 (Gemini) | ✅ Gemini | ⚠️ 4 | ⚠️ 3 |
| `p7.5_claim_grouping.py` | 127 | 소구점 그루핑 (Gemini) | ✅ Gemini | ⚠️ 3 | ⚠️ 5 |
| `p08_visual.py` | 192 | 영상 분석 (Gemini) | ✅ Gemini | ⚠️ 4 | ⚠️ 3 |
| `p09_engage.py` | 181 | 몰입도 분석 (Gemini) | ✅ Gemini | ⚠️ 4 | ⚠️ 3 |
| `p10_script.py` | 609 | 대본 생성 (Gemini) | ✅ Gemini | ⚠️ 4 | ✅ 10 |
| `p11_merge.py` | 163 | 씬 병합 | ❌ 로컬 | ❌ 0 | ⚠️ 4 |
| `p12_build.py` | 687 | RecipeJSON 조립 | ❌ 로컬 | ❌ 0 | ⚠️ 4 |
| `p13_evaluate.py` | 709 | 평가/채점 (Gemini) | ✅ Gemini | ⚠️ 4 | ✅ 7 |
| `orchestrator.py` | 453 | 파이프라인 오케스트레이터 | — | — | — |

#### 프롬프트 품질 분석

| 파이프라인 | 프롬프트 품질 | 개선 필요 여부 |
|-----------|--------------|----------------|
| `p10_script.py` | ✅ P10 수준 — 상세하고 체계적 | 기준점 |
| `p13_evaluate.py` | ✅ 양호 — 채점 기준 명확 | 소폭 개선 가능 |
| `p04_classify.py` | ⚠️ 보통 — 분류 지시 있으나 예시 부족 | 개선 권장 |
| `p07_product.py` | ⚠️ 보통 | 개선 권장 |
| `p08_visual.py` | ⚠️ 보통 | 개선 권장 |
| `p09_engage.py` | ⚠️ 보통 | 개선 권장 |
| `p7.5_claim_grouping.py` | ⚠️ 보통 | 개선 권장 |

#### 에러 핸들링 위험 구간

- **p05, p06, p11, p12**: try/except 0개. 로컬 전용이라 API 실패는 없지만, 데이터 누락/형식 오류 시 전체 파이프라인 중단 위험
- **p12_build.py** (687줄): RecipeJSON 조립에서 필드 누락 시 무한 기본값 폴백 → 디버깅 어려움

---

## 2. 리팩토링 우선순위

### P1 (즉시, 1주 내) — 서비스 안정성 + 코드 품질

| ID | 항목 | 대상 파일 | 이유 |
|----|------|-----------|------|
| P1-1 | `compare.py` 분할 | `backend/app/services/compare.py` | 1,070줄 → 4개 모듈로 분할. 유지보수 불가 수준 |
| P1-2 | `radar.py` 분할 | `backend/app/routes/radar.py` | 1,010줄 → 3개 라우터로 분할 |
| P1-3 | Gemini 클라이언트 통합 | `compare.py`, `guide_worker.py` | `core/gemini_utils.make_client()` 로 통합 |
| P1-4 | 파이프라인 에러 핸들링 추가 | `p05`, `p06`, `p11`, `p12` | try/except 0 → 기본 에러 핸들링 추가 |

### P2 (1~2주) — 구조 개선

| ID | 항목 | 대상 파일 | 이유 |
|----|------|-----------|------|
| P2-1 | `ComparePage.tsx` 분할 | `frontend/src/pages/ComparePage.tsx` | 831줄 → 훅 + 서브 컴포넌트 분리 |
| P2-2 | `api.ts` 도메인별 분리 | `frontend/src/lib/api.ts` | 821줄 → `api/analyze.ts`, `api/compare.ts`, `api/radar.ts` 등 |
| P2-3 | `types/index.ts` 분할 | `frontend/src/types/index.ts` | 629줄 → 도메인별 타입 파일 |
| P2-4 | `AnalyzePage.tsx` 분할 | `frontend/src/pages/AnalyzePage.tsx` | 642줄 → 업로드 훅 + 상태 훅 분리 |
| P2-5 | `p12_build.py` 리팩토링 | `core/pipeline/p12_build.py` | 687줄. 빌더 패턴 또는 섹션별 함수 추출 |
| P2-6 | `p10_script.py` 분할 | `core/pipeline/p10_script.py` | 609줄. 프롬프트 템플릿 분리 |

### P3 (2~4주) — 기술 부채 해소

| ID | 항목 | 대상 파일 | 이유 |
|----|------|-----------|------|
| P3-1 | Report_v1 마이그레이션 + 삭제 | `frontend/src/components/Report_v1/` | 4,222줄 레거시. DemoReportPage를 Report v2 기반으로 재작성 후 삭제 |
| P3-2 | `any` 타입 제거 | 5개 파일 | 타입 안전성 향상 |
| P3-3 | 파이프라인 프롬프트 품질 향상 | `p04`, `p07`, `p08`, `p09` | P10 수준으로 개선 |
| P3-4 | `ReportPage_v2.tsx` → `ReportPage.tsx` 통합 | v1/v2 페이지 정리 | 764줄 + Report_v1 의존 제거 |
| P3-5 | 워커 재시도 로직 | `backend/app/worker.py` | 실패 시 재시도/DLQ 패턴 추가 |

---

## 3. 각 항목별 구체적 명세

### P1-1: `compare.py` 분할 (1,070줄 → 4개 모듈)

**현재**: 17개 함수가 한 파일에 혼재 (DB조회 + AI호출 + 비교 로직 + 저장)

**목표 구조**:
```
backend/app/services/compare/
├── __init__.py          # 공개 API re-export
├── db.py                # resolve_result_ids, fetch_content_dna_rows, fetch_recipe_claims, _get_content_dna_value
├── structure.py         # build_structure_comparison, build_structure_comparison_v2, build_appeal_comparison, _extract_value, _determine_winner, _safe_float
├── ai.py                # match_claims_via_gemini, generate_coaching_via_gemini, generate_cross_insights, _parse_gemini_json
└── report.py            # extract_recipe_summary, _extract_script_text, save_comparison_report
```

**작업 내용**:
1. `services/compare/` 디렉토리 생성
2. 함수를 역할별로 분리
3. `_get_gemini()` 제거 → `core.gemini_utils.make_client()` 사용
4. `__init__.py`에서 기존 import 경로 호환 유지
5. 기존 `routes/compare.py` import 수정

---

### P1-2: `radar.py` 분할 (1,010줄 → 3개 라우터)

**현재**: 채널 관리 + 피드/수집 + 검색/트렌딩이 한 파일

**목표 구조**:
```
backend/app/routes/radar/
├── __init__.py          # APIRouter merge
├── channels.py          # add_channel, list_channels, delete_channel, _resolve_*_channel (5개 함수)
├── feed.py              # get_feed, collect_channel, collect_all, _dispatch_collect, _collect_*_for_channel (8개 함수)
└── search.py            # search_reels_endpoint, get_trending, refresh_trending, _search_* (10개 함수)
```

---

### P1-3: Gemini 클라이언트 통합

**현재**: 3곳에서 각각 `genai.Client()` 생성
- `backend/app/services/compare.py:15` → `_get_gemini()`
- `backend/app/services/guide_worker.py:23` → `_get_gemini_client()`
- `core/gemini_utils.py:22` → `make_client()`

**목표**: `core.gemini_utils.make_client()` 하나로 통합. backend 서비스에서 직접 import.

---

### P1-4: 파이프라인 에러 핸들링 추가

**대상**: `p05_temporal.py`, `p06_scene.py`, `p11_merge.py`, `p12_build.py`

**현재**: try/except 0개. 데이터 형식 오류 시 전체 파이프라인 크래시.

**추가할 패턴**:
```python
async def run(prev_data, **kwargs):
    try:
        # 기존 로직
        ...
    except KeyError as e:
        logger.error(f"Missing required field: {e}")
        raise PipelineStepError(f"p05_temporal: missing field {e}") from e
    except Exception as e:
        logger.error(f"p05_temporal failed: {e}", exc_info=True)
        raise
```

각 파일의 `run()` 함수에 최소한의 try/except + 로깅 추가.

---

### P2-1: `ComparePage.tsx` 분할 (831줄)

**목표**:
```
pages/ComparePage.tsx        → ~200줄 (레이아웃 + 라우팅)
hooks/useCompare.ts          → ~200줄 (데이터 로드 + 상태 관리)
components/Compare/           → 기존 + 추가 서브 컴포넌트
```

---

### P2-2: `api.ts` 도메인별 분리 (821줄)

**목표**:
```
lib/api/
├── index.ts          # axios 인스턴스 + 공통 설정
├── analyze.ts        # 분석 관련 API
├── compare.ts        # 비교 관련 API
├── radar.ts          # 레이더 관련 API
├── library.ts        # 라이브러리 API
├── admin.ts          # 관리자 API
└── auth.ts           # 인증 관련 API
```

---

### P3-1: Report_v1 마이그레이션 + 삭제

**단계**:
1. DemoReportPage에서 사용하는 Report_v1 컴포넌트 6개 식별
2. Report (v2) 컴포넌트로 대체 또는 재작성
3. ReportPage_v2의 Report_v1 의존 6개 제거
4. Report_v1/ 폴더 전체 삭제 (23파일, 4,222줄)
5. DemoReportPage를 Report v2 기반으로 재작성

---

### P3-3: 파이프라인 프롬프트 품질 향상

**기준**: P10(`p10_script.py`)의 프롬프트 패턴
- 역할 지정 (You are a ...)
- 입력 데이터 구조 명시
- 출력 JSON 스키마 명시
- Few-shot 예시 포함
- 경계 조건 지시

**대상 및 개선 포인트**:
- `p04_classify.py`: 분류 카테고리별 예시 추가
- `p07_product.py`: 제품 정보 추출 규칙 강화
- `p08_visual.py`: 시각적 분석 기준 상세화
- `p09_engage.py`: 몰입도 채점 루브릭 추가

---

## 4. 예상 작업량

| ID | 항목 | 난이도 | 예상 시간 | 비고 |
|----|------|--------|-----------|------|
| P1-1 | compare.py 분할 | ⭐⭐ | 2~3h | 기계적 분리. import 경로 수정 주의 |
| P1-2 | radar.py 분할 | ⭐⭐ | 2~3h | 라우터 prefix 설정 주의 |
| P1-3 | Gemini 클라이언트 통합 | ⭐ | 30m | 단순 교체 |
| P1-4 | 파이프라인 에러 핸들링 | ⭐⭐ | 2h | 4개 파일에 try/except 추가 |
| P2-1 | ComparePage 분할 | ⭐⭐⭐ | 3~4h | 상태 관리 분리 복잡 |
| P2-2 | api.ts 분리 | ⭐⭐ | 2h | import 경로 전체 수정 필요 |
| P2-3 | types/index.ts 분할 | ⭐⭐ | 1~2h | 의존성 그래프 확인 필요 |
| P2-4 | AnalyzePage 분할 | ⭐⭐⭐ | 3h | 커스텀 훅 추출 |
| P2-5 | p12_build.py 리팩토링 | ⭐⭐ | 2~3h | 빌더 패턴 적용 |
| P2-6 | p10_script.py 분할 | ⭐⭐ | 1~2h | 프롬프트 템플릿 분리 |
| P3-1 | Report_v1 마이그레이션 | ⭐⭐⭐⭐ | 8~12h | UI 재작성 + 테스트 |
| P3-2 | any 타입 제거 | ⭐ | 1h | 5개 파일, 12곳 |
| P3-3 | 프롬프트 품질 향상 | ⭐⭐⭐ | 4~6h | 4개 파이프라인 프롬프트 재작성 + 테스트 |
| P3-4 | ReportPage 통합 | ⭐⭐⭐ | 4~6h | P3-1 완료 후 진행 |
| P3-5 | 워커 재시도 로직 | ⭐⭐⭐ | 3~4h | DLQ 패턴 설계 필요 |

### 총 예상: ~38~53시간 (P1: 7h, P2: 12~14h, P3: 20~30h)

---

## 5. 요약

### 주요 발견
1. **백엔드 2개 파일이 1,000줄 초과** — `compare.py`(1,070), `radar.py`(1,010). 즉시 분할 필요
2. **Report_v1 레거시** — 4,222줄, i18n 미적용, `any` 다수. 삭제 가능하나 DemoReportPage/ReportPage_v2 의존으로 마이그레이션 선행 필요
3. **파이프라인 4개 파일에 에러 핸들링 부재** — p05, p06, p11, p12 (합계 1,198줄)
4. **Gemini 클라이언트 3중 중복** — 즉시 통합 가능
5. **프론트엔드 대형 파일 4개** — ComparePage(831), api.ts(821), ReportPage_v2(764), AnalyzePage(642)

### 권장 실행 순서
1. P1-3 (Gemini 통합, 30분) → P1-1 (compare.py) → P1-2 (radar.py) → P1-4 (에러 핸들링)
2. P2-2 (api.ts) → P2-3 (types) → P2-1 (ComparePage) → P2-4 (AnalyzePage)
3. P3-1 (Report_v1 마이그레이션) → P3-4 (ReportPage 통합) → P3-2 (any 제거) → P3-3 (프롬프트)
