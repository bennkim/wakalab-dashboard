# R35: 다국어(i18n) 전체 적용

> 상태: **Plan — 주인님 검토 대기**
> 생성일: 2026-03-15

## 목적
프론트엔드 + 백엔드 파이프라인 전체 다국어 대응.
지원 언어: 한국어(ko), 영어(en), 일본어(ja)

---

## 현재 프롬프트/코드 정밀 분석 결과

### 파이프라인 언어 처리 현황

| 단계 | output_language 지원 | 하드코딩 | 상세 |
|------|---------------------|---------|------|
| **P1 STT** | ❌ 없음 | `language_hints: ["ko", "en"]` 하드코딩 | Soniox API. 다국어 STT는 자동 감지이므로 큰 문제 아님 |
| **P2 SCAN** | ✅ `{output_language}` | 없음 | `target_audience`, 설명문 출력 언어 동적 |
| **P4 CLASSIFY** | ❌ 없음 | 없음 | 분류 결과는 enum이라 언어 무관 |
| **P7 PRODUCT** | ✅ `{output_language}` | 없음 | claims 설명 동적 |
| **P7.5 CLAIM** | ❌ 없음 | 🔴 **전체 프롬프트 한국어 하드코딩** | "한국어로 출력", "그룹 이름", "핵심 셀링 포인트" 등 |
| **P8 VISUAL** | ✅ `{output_language}` | 없음 | 씬 설명 동적 |
| **P9 ENGAGE** | ✅ `{output_language}` | 없음 | 참여도 분석 동적 |
| **P10 SCRIPT** | ✅ `{output_language}` | 없음 | 대본 분석 동적 |
| **P12 BUILD** | ✅ `output_language` | 🟡 **한국어 매핑 상수** | `_BLOCK_KO`, `_CLAIM_TYPE_KO`, `_STYLE_KO` → 전략 요약이 항상 한국어 |
| **P13 EVALUATE** | ✅ `{output_language}` | 없음 | 코칭/개선사항 동적 |

### 백엔드 서비스 언어 처리 현황

| 파일 | 하드코딩 | 상세 |
|------|---------|------|
| **worker.py** | 🔴 `output_language` 미전달 | PipelineConfig에 output_language 안 넘김 → 항상 기본값 "ko" |
| **compare.py** | 🟡 2곳 | `"theme": "그룹 주제 (한국어)"` (180줄, 201줄) |
| **guide_worker.py** | 🔴 전체 | `"자연스러운 한국어 구어체로 작성"` + 프롬프트 전체 한국어 |
| **compare_worker.py** | ⚪ 없음 | compare.py 함수 호출만 |

### 프론트엔드 한국어 상수

| 파일 | 내용 |
|------|------|
| **recipe-utils.ts** | `BLOCK_LABELS` (15개), `BLOCK_TYPE_KO` (10개), `translateFieldNames()` (30+매핑) |
| **claimColors.ts** | 소구 유형명 6개 (가격, 경험, 신뢰, 기능, 가치, 감성) |
| **ClaimTag.tsx** | 소구 유형 라벨 |

### orchestrator 언어 전달 흐름 (이미 구현)
```
PipelineConfig.output_language
  → P2(✅) → P7(✅) → P8(✅) → P9(✅) → P10(✅) → P12(✅) → P13(✅)
  ❌ P1(불필요) → ❌ P4(불필요) → ❌ P7.5(누락!)
```

---

## 실행 계획

### Phase 1 — DB + API 언어 전달 체인

**1-1. DB 마이그레이션**
```sql
-- user_profiles에 언어 설정
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS preferred_language text DEFAULT 'ko';
-- jobs에 요청 시 언어 기록
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS language text DEFAULT 'ko';
-- compare_jobs에도
ALTER TABLE compare_jobs ADD COLUMN IF NOT EXISTS language text DEFAULT 'ko';
-- guide_jobs에도
ALTER TABLE guide_jobs ADD COLUMN IF NOT EXISTS language text DEFAULT 'ko';
```

**1-2. analyze.py 수정** (2줄)
- 분석 요청 시 `user_profiles.preferred_language` 조회 → `jobs.language`에 저장

**1-3. worker.py 수정** (3줄)
- `jobs.language` 읽어서 `PipelineConfig(output_language=lang)` 전달
```python
# 현재
config = PipelineConfig(video_path=str(video_path), ...)
# 변경
config = PipelineConfig(video_path=str(video_path), output_language=language, ...)
```

**1-4. compare.py 수정** (4줄)
- `"그룹 주제 (한국어)"` → `"그룹 주제 ({language})"` (180줄, 201줄)
- `match_claims_via_gemini()`, `generate_coaching_via_gemini()`에 `language` 파라미터 추가

**1-5. compare_worker.py 수정** (3줄)
- `compare_jobs.language` 조회 → compare 함수에 전달

**1-6. guide_worker.py 수정** (10줄)
- `guide_jobs.language` 조회
- 프롬프트: `"자연스러운 한국어 구어체로 작성"` → 언어별 분기
```python
lang_instructions = {
    "ko": "자연스러운 한국어 구어체로 작성",
    "en": "Write in natural, conversational English",
    "ja": "自然な日本語の口語体で作成",
}
```

### Phase 2 — 파이프라인 프롬프트 수정

**2-1. P7.5 claim_grouping.py** (핵심! 가장 큰 변경)
- 전체 프롬프트가 한국어 → `output_language` 파라미터 추가
- 프롬프트 3벌 (ko/en/ja) 또는 영어 기반 + 출력 언어 지시
- **추천: 영어 기반 프롬프트 + `"Output all text in {output_language}"` 지시**
```python
async def run(claims, api_key=None, output_language="ko"):
```
- orchestrator.py에서 `output_language` 전달 추가

**2-2. P12 build.py 한국어 매핑 다국어화** (20줄)
- `_BLOCK_KO` → `_BLOCK_LABELS = {"ko": {...}, "en": {...}, "ja": {...}}`
- `_CLAIM_TYPE_KO` → 동일 패턴
- `_STYLE_KO` → 동일 패턴
- `_build_strategy()` 에서 `output_language`에 따라 매핑 선택

**2-3. P1 STT language_hints** (선택)
- 현재 `["ko", "en"]` → `["ko", "en", "ja"]` 추가 (간단)

### Phase 3 — 프론트엔드 i18n

**3-1. recipe-utils.ts 다국어화** (30줄)
- `BLOCK_LABELS` → `t('blocks.hook')` 등으로 교체, 또는 언어별 매핑
- `BLOCK_TYPE_KO` → `BLOCK_TYPE_LABELS[lang]`
- `translateFieldNames()` → 언어 파라미터 추가 + en/ja 매핑

**3-2. claimColors.ts + ClaimTag.tsx** (10줄)
- 소구 유형명 6개 다국어화

**3-3. Report 컴포넌트 한국어 하드코딩 → t()** (15개 파일, ~170키)
| 파일 | 예상 키 수 |
|------|----------|
| VideoSummaryCard.tsx | ~30 |
| CoachingCard.tsx | ~25 |
| SceneCards.tsx | ~20 |
| ProductClaimsCard.tsx | ~15 |
| UnifiedTimeline.tsx | ~15 |
| StructureSection.tsx | ~15 |
| EngagementSection.tsx | ~10 |
| EvaluationSection.tsx | ~5 |
| HookAnalysisCard.tsx | ~5 |
| PersuasionFlowCard.tsx | ~5 |
| SceneAnalysisCard.tsx | ~5 |
| TimelineDetail.tsx | ~5 |
| PositioningCard.tsx | ~5 |
| ui/InfoCard.tsx | ~3 |
| ui/HighlightBox.tsx | ~2 |

**3-4. 페이지 컴포넌트** (7개 파일, ~110키)
| 파일 | 예상 키 수 |
|------|----------|
| ComparePage.tsx | ~25 |
| AnalyzePage.tsx | ~15 |
| LibraryPage.tsx | ~20 |
| GuideReportPage.tsx | ~15 |
| JobStatusPage.tsx | ~10 |
| RadarPage.tsx | ~15 |
| ContactPage.tsx | ~10 |

**3-5. 온보딩** (2개 파일, ~35키)
- OnboardingModal.tsx (~20)
- ExtraInfoForm.tsx (~15)

**3-6. 로케일 파일 업데이트** (3개 파일)
- ko.json: ~315키 추가
- en.json: 영어 번역
- ja.json: 일본어 번역

### Phase 4 — 언어 설정 연동

**4-1. 프론트 언어 변경 → DB 저장** (5줄)
- 현재 🇰🇷 드롭다운은 i18next만 변경 → `user_profiles.preferred_language` 업데이트 추가

**4-2. 분석/비교/가이드 요청 시 `lang` 전달** (각 3줄)
- API 호출에 현재 i18n 언어 포함

---

## 제외 (이번 스코프 밖)
- ❌ 어드민 페이지 (내부용)
- ❌ Report_v1 (레거시)
- ❌ InsightsPage (excluded)
- ❌ 기존 분석 결과 재번역 (새 분석부터 적용)
- ❌ P4 classify (enum 출력, 언어 무관)

## 완료 기준
- [ ] worker.py → PipelineConfig에 output_language 동적 전달
- [ ] P7.5: 한국어 하드코딩 프롬프트 → 동적 언어
- [ ] P12: 한국어 매핑 상수 → 다국어 매핑
- [ ] compare.py: "한국어" 하드코딩 제거
- [ ] guide_worker.py: 프롬프트 다국어화
- [ ] Report 컴포넌트 + 페이지: 한국어 하드코딩 → t()
- [ ] recipe-utils.ts: 다국어 매핑
- [ ] ko/en/ja 로케일 파일 동기화 (~315키 추가)
- [ ] 언어 변경 → DB 저장 연동
- [ ] `npm run build` 통과
- [ ] 기존 한국어 분석 결과 깨지지 않음 (하위 호환)

## 리스크 & 대응
| 리스크 | 대응 |
|--------|------|
| P7.5 프롬프트 변경 → 출력 품질 저하 | 영어 프롬프트 + 출력 언어만 지정 (Gemini는 영어 프롬프트에 더 정확) |
| P12 매핑 누락 | 매핑 없는 값은 원본(영어) 그대로 출력 (fallback) |
| 일본어 번역 품질 | 1차 기계 번역 → 추후 네이티브 검수 |
| 기존 데이터 호환 | `translateFieldNames()`에 fallback 유지, DB 언어 컬럼 DEFAULT 'ko' |
| 번역 키 누락 | i18next `fallbackLng: 'ko'` 설정으로 미번역 키는 한국어 표시 |

## 예상 공수
| Phase | 포지 예상 시간 |
|-------|--------------|
| 1 (DB+API) | 20분 |
| 2 (프롬프트) | 30분 |
| 3 (프론트) | 1~1.5시간 |
| 4 (연동) | 10분 |
| **합계** | **2~2.5시간** |
