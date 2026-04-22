# R45: 크로스 분석 재설계

> 상태: **Plan → 승인 대기**
> 명세서: `docs/WAKALAB_CROSS_ANALYSIS_SPEC.md`
> 참조: `docs/WAKALAB_MENU_GUIDE.md`

---

## 목표
기존 비교 분석(3파트 나열형)을 **서사 중심 4섹션 단일 스크롤** 리포트로 재설계.
모드 A(패턴 추출)/B(벤치마크) 분기 + CrossAnalysisJSON 구조화.

---

## Phase 분할

### Phase 1: 백엔드 — 스키마 + 로컬 계산 (1~2일)

**파일**: `backend/app/services/compare.py`, `backend/app/services/compare_worker.py`, `backend/app/routes/compare.py`

1. **API 변경**: `CompareRequest` 필드 변경
   - `scenario` → `mode` ("pattern" | "benchmark")
   - `base_result_id` → `target_job_id`
   - `result_ids` 유지 (프론트는 job_id 전달, 백엔드에서 resolve)

2. **DB**: `compare_jobs` 컬럼 추가
   - `mode text` (pattern/benchmark)
   - `target_job_id uuid`
   - `cross_analysis_json jsonb`
   - 기존 `scenario`, `base_result_id` 유지 (하위호환)

3. **구조 비교 확장** (`build_structure_comparison` 리팩토링)
   - content_dna 기반 항목 유지
   - RecipeJSON에서 추가 추출: `style.primary`, `meta.product_exposure_pct`, `script.blocks.length`
   - `winner_video_id` + `winner_reason` 계산 (수치형만, 맥락 의존형은 null)
   - 출력: `StructureComparison` 구조

4. **소구 비교 계산** (신규 함수)
   - RecipeJSON `product.claims[]`에서 type별 집계
   - `AppealComparison.by_type[]` 생성
   - AppealType: composition/function/experience/trust/value/comparison/emotion (7종)

**완료 기준**: 로컬 계산 함수가 CrossAnalysisJSON의 ❸❹ 부분을 정확히 생성

---

### Phase 2: 백엔드 — Gemini 프롬프트 + JSON 조립 (1~2일)

1. **RecipeJSON 요약본 추출 함수** (`extract_recipe_summary`)
   - content_dna + RecipeJSON에서 Gemini에 전달할 핵심 필드만 추출
   - evaluation, summary.strategy, engagement 등 content_dna에 없는 것만 RecipeJSON에서

2. **Gemini 프롬프트 재설계** (기존 `generate_coaching_via_gemini` → `generate_cross_insights`)
   - 모드 A(pattern): 공통점 3~5개 + 차이점 2~3개
   - 모드 B(benchmark): 차이점 3~5개 + 공통점 2~3개
   - 출력: `CrossSummary` + `CrossInsights` + `appeal_strategy_summary`
   - 다국어: `{output_language}` 동적 처리

3. **CrossAnalysisJSON 조립** + DB 저장
   - videos[] 메타 구성
   - ❶summary + ❷insights (Gemini) + ❸structure + ❹appeal (로컬) 합체
   - `compare_jobs.cross_analysis_json`에 저장

4. **언어 버그 수정**: 프롬프트 output 언어 동적화

**완료 기준**: `/api/compare` 호출 → `cross_analysis_json`에 완전한 CrossAnalysisJSON 저장

---

### Phase 3: 프론트 — 입력 페이지 (반나절)

**파일**: `frontend/src/pages/ComparePage.tsx`

1. **ModeSelector 카드 UI**
   - 패턴 추출 / 벤치마크 2개 카드
   - 벤치마크 선택 시 하위에 개선 대상 영상 라디오 표시
   - 버튼 텍스트: "크로스 분석 시작"

2. **API 요청 변경**: scenario/base_result_id → mode/target_job_id

3. **i18n**: 모드 선택 관련 ko/en/ja 키 추가

**완료 기준**: 모드 선택 → API 전송까지 동작

---

### Phase 4: 프론트 — 리포트 4섹션 (2~3일)

**파일**: 신규 컴포넌트 5~6개 + ComparePage 리포트 영역 재작성

1. **CrossReportHeader**: 모드 표시 + 영상 카드 (썸네일/이름/카테고리/길이)
2. **CrossSummaryCard** (❶): headline 강조 + description
3. **InsightsSection** (❷): 모드별 공통점/차이점 카드 목록, category 태그
4. **StructureComparisonTable** (❸): 기존 테이블 리팩토링 + ★winner + 툴팁
5. **AppealComparisonTable** (❹): 소구 유형별 비율 막대 + 대표 소구 텍스트
6. **i18n**: 리포트 관련 ko/en/ja 키 40~50개

**완료 기준**: CrossAnalysisJSON 기반으로 4섹션 렌더링, 모드 A/B 분기 정상

---

### Phase 5: 통합 테스트 + 배포 (1일)

1. 모드 A + 2개 영상 테스트
2. 모드 B + 2개 영상 테스트
3. 3개 영상 테스트
4. 영어/일본어 언어 테스트
5. null 데이터 처리 확인
6. 빌드 + Cloud Run + CF Pages 배포

**완료 기준**: 전 모드/언어/영상 수 조합 정상 동작

---

## 검토 시 반영한 수정 사항

| # | 명세서 원안 | 수정 | 이유 |
|---|-----------|------|------|
| 1 | 시나리오 A=pattern, B=benchmark | `mode` 필드로 교체, 기존 `scenario`와 매핑 정리 | 기존 코드 A=개선, B=패턴이라 반대 |
| 2 | AppealType 6종 | 7종 (+emotion) | 현재 파이프라인에 emotion 타입 존재 |
| 3 | "한국어로 작성하세요" 하드코딩 | `{output_language}` 동적 | 기존 다국어 지원 유지 |
| 4 | 모든 winner를 판단 | 수치형만 로컬 판단, 나머지 null | 맥락 의존 항목은 단순 비교 부적절 |
| 5 | content_dna에 없는 항목 | RecipeJSON에서 on-the-fly 계산 | DB 스키마 최소 변경 |
| 6 | StructureComparison label 한국어 고정 | 프론트 i18n 키로 처리, 백엔드는 key만 전달 | 다국어 일관성 |

---

## 예상 공수: 5~7일 (포지 위임 기준)
