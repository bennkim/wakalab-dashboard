# WakaLab 크로스 분석 구현 명세서 (확정본)

> 작성일: 2026-03-15
> 상태: **확정 — 구현 착수 가능**
> 대상: AI 에이전트 (백엔드 + 프론트엔드 구현)
> 참조: `WAKALAB_MENU_GUIDE.md`, `WAKALAB_REPORT_IMPL_SPEC.md`

---

## 0. 개요

### 0.1 크로스 분석이란
분석 완료된 영상 2~3개의 RecipeJSON을 백엔드에서 크로스 분석하여 **CrossAnalysisJSON**을 생성하고, 프론트엔드가 이를 읽어 리포트를 표시한다.

### 0.2 핵심 흐름
```
유저: 분석된 영상 2~3개 선택 + 모드 선택
  ↓
프론트: 백엔드에 크로스 분석 요청
  ↓
백엔드: 2~3개 RecipeJSON을 Supabase에서 조회
  ↓
백엔드: RecipeJSON 기반 구조 비교 데이터 계산 (로컬)
  ↓
백엔드: RecipeJSON + 모드 정보를 Gemini에 전달 → AI 서사 생성
  ↓
백엔드: CrossAnalysisJSON 조립 → Supabase에 저장
  ↓
프론트: CrossAnalysisJSON 읽어서 리포트 표시
```

### 0.3 2가지 모드

| 모드 | 유저 선택 | 핵심 질문 | AI 분석 강조점 |
|------|----------|----------|-------------|
| **A. 패턴 추출** | "없음 — 패턴만 보고 싶어요" | "이 영상들의 공통 성공 공식이 뭐야?" | 공통점 중심, 차이점은 참고 |
| **B. 벤치마크** | 특정 영상을 개선 대상으로 선택 | "내 영상, 뭘 바꿔야 해?" | 차이점 중심, 공통점은 "유지할 것" |

---

## 1. CrossAnalysisJSON 스키마

### 1.1 전체 구조

```typescript
interface CrossAnalysisJSON {
  schema_version: "1.0";
  mode: "pattern" | "benchmark";
  target_video_id: string | null;       // 벤치마크 모드에서 개선 대상 영상의 job_id (패턴 모드면 null)
  videos: VideoSummary[];               // 비교 대상 영상 2~3개의 기본 정보
  
  // ❶ 비교 요약 (AI 생성 — 서사)
  summary: CrossSummary;
  
  // ❷ 공통점 / 차이점 (AI 생성 — 서사 + 근거)
  insights: CrossInsights;
  
  // ❸ 구조 비교 (로컬 계산 — 데이터)
  structure_comparison: StructureComparison;
  
  // ❹ 소구 비교 (로컬 계산 + AI 보강 — 데이터)
  appeal_comparison: AppealComparison;
  
  // 메타
  pipeline: {
    analyzed_at: string;                // ISO 8601
    model_version: string;
    token_usage: {
      total_input: number;
      total_output: number;
      estimated_cost_usd: number;
    };
  };
}
```

### 1.2 VideoSummary — 비교 대상 영상 기본 정보

```typescript
interface VideoSummary {
  job_id: string;                       // jobs 테이블 PK
  video_name: string;                   // 원본 파일명
  thumbnail_url: string | null;         // 썸네일
  identity: {
    name: string;                       // 제품명
    brand: string | null;               // 브랜드
    category_ko: string;                // 카테고리 (한국어)
    platform: string;                   // 플랫폼
  };
  meta: {
    duration: number;                   // 길이 (초)
  };
  is_target: boolean;                   // 벤치마크 모드에서 개선 대상 여부
}
```

### 1.3 CrossSummary — ❶ 비교 요약

```typescript
interface CrossSummary {
  // 모드 A (패턴): "이 영상들의 공통 성공 공식은 ___이다"
  // 모드 B (벤치마크): "[대상 영상]이 개선해야 할 핵심은 ___이다"
  headline: string;                     // 한 줄 핵심 결론
  
  // 2~3문장 요약
  description: string;                  // 상세 요약 텍스트
}
```

### 1.4 CrossInsights — ❷ 공통점 / 차이점

```typescript
interface CrossInsights {
  // 모드에 따라 강조 순서가 다름
  // 모드 A: commonalities가 메인, differences가 부가
  // 모드 B: differences가 메인, commonalities가 부가 ("유지할 것")
  
  commonalities: InsightItem[];         // 공통점 목록
  differences: InsightItem[];           // 차이점 목록
}

interface InsightItem {
  title: string;                        // 인사이트 제목 (예: "강력한 훅으로 시작하는 공통 구조")
  finding: string;                      // 현재 상태 / 발견 사항 (예: "두 영상 모두 가격 앵커링 훅을 사용")
  implication: string;                  // 시사점 / 제안 (예: "이 카테고리에서 가격 앵커링은 검증된 훅 전략입니다")
  evidence: string;                     // 근거 데이터 (예: "영상 A: 첫 3초 변화량 50.5, 영상 B: 40.5")
  category: InsightCategory;            // 인사이트 분류
  related_videos: string[];             // 관련 영상 job_id 목록
}

type InsightCategory = 
  | "hook"          // 훅 관련
  | "structure"     // 구조/블록 흐름 관련
  | "appeal"        // 소구 관련
  | "style"         // 스타일/연출 관련
  | "rhythm"        // 편집 리듬 관련
  | "engagement";   // 참여도 관련
```

### 1.5 StructureComparison — ❸ 구조 비교 테이블

```typescript
interface StructureComparison {
  items: ComparisonItem[];
}

interface ComparisonItem {
  label: string;                        // 비교 항목명 (한국어)
  key: string;                          // 항목 식별자
  values: VideoValue[];                 // 각 영상의 값 (2~3개)
  winner_video_id: string | null;       // 우위 영상 job_id (없으면 null — 우열 없음)
  winner_reason: string | null;         // 우위 판단 근거 (예: "변화량이 높을수록 시청자 몰입도 상승")
}

interface VideoValue {
  video_id: string;                     // job_id
  value: string | number;               // 표시할 값
  raw_value: number | null;             // 정렬/비교용 원시 값 (수치형 항목만)
}
```

**비교 항목 (items) 목록:**

| key | label | 데이터 소스 (RecipeJSON) | 우위 판단 기준 |
|-----|-------|----------------------|-------------|
| `duration` | 길이(초) | `meta.duration` | 없음 (우열 없음) |
| `platform` | 플랫폼 | `identity.platform` | 없음 |
| `cut_count` | 컷 수 | `visual.rhythm.total_cuts` | 높을수록 역동적 (단, 맥락 의존) |
| `hook_type` | 훅 유형 | `engagement.retention_analysis.hook_type` | 없음 (유형 차이만) |
| `hook_strength` | 훅 강도 | `engagement.retention_analysis.hook_strength` | strong > moderate > weak |
| `first_3s_dynamics` | 첫 3초 변화량 | `engagement.retention_analysis.hook_scan.first_3s` | 높을수록 좋음 |
| `flow_order` | 블록 순서 | `script.flow_order` | 없음 (구조 차이만) |
| `appeal_distribution` | 소구 분포 | `product.claims[]` 유형별 비율 | 없음 (분포 차이만) |
| `avg_cut_duration` | 컷 평균 길이 | `visual.rhythm.avg_cut_duration` | 짧을수록 빠른 리듬 |
| `dynamics_avg` | 변화량 평균 | `visual.rhythm.attention_curve.avg` | 높을수록 역동적 |
| `dynamics_std` | 변화량 표준편차 | 별도 계산 필요 | 높을수록 변화 다양 |
| `human_presence` | 인물 등장 | `meta.human_presence.type` | 없음 |
| `voice_type` | 음성 타입 | `meta.audio.voice` + 분석 | 없음 |
| `text_overlay` | 텍스트 오버레이 | `scenes[].production.text_usage` 집계 | 없음 |
| `style_primary` | 주 스타일 | `style.primary` | 없음 |
| `product_exposure_pct` | 제품 노출률 | `meta.product_exposure_pct` | 높을수록 좋음 (마케팅 영상 기준) |
| `block_count` | 블록 수 | `script.blocks.length` | 없음 (맥락 의존) |

### 1.6 AppealComparison — ❹ 소구 비교

```typescript
interface AppealComparison {
  // 소구 유형별 비교
  by_type: AppealTypeComparison[];
  
  // AI가 생성한 소구 전략 비교 요약
  strategy_summary: string | null;      // "영상 A는 신뢰 중심, 영상 B는 경험 중심 소구 전략"
}

interface AppealTypeComparison {
  type: AppealType;                     // 소구 유형
  type_label: string;                   // 한국어 라벨 (예: "신뢰/권위")
  videos: AppealVideoData[];            // 각 영상의 해당 소구 데이터
}

type AppealType = "composition" | "function" | "experience" | "trust" | "value" | "comparison";

interface AppealVideoData {
  video_id: string;                     // job_id
  percentage: number;                   // 해당 소구 비율 (예: 33)
  count: number;                        // 해당 소구 건수
  representative_claim: string | null;  // 대표 소구 텍스트 (가장 강한 것 1개)
  strategy: string | null;             // 대표 전략 태그 (예: "price_anchor")
}
```

**AppealType 한국어 라벨:**
```typescript
const APPEAL_LABELS: Record<AppealType, string> = {
  composition: "성분/원료",
  function: "기능/효과",
  experience: "체험/후기",
  trust: "신뢰/권위",
  value: "가격/가치",
  comparison: "비교/차별"
};
```

---

## 2. 백엔드 구현 명세

### 2.1 API 엔드포인트

**기존 유지 또는 수정:**
```
POST /api/compare
```

**요청 본문:**
```typescript
{
  job_ids: string[];              // 비교할 영상 2~3개의 job_id
  mode: "pattern" | "benchmark";  // 모드
  target_job_id: string | null;   // 벤치마크 모드에서 개선 대상 (패턴이면 null)
}
```

**응답:**
```typescript
{
  compare_job_id: string;         // 비교 작업 ID
  status: "processing";
}
```

비동기 처리 (Cloud Tasks) → 완료 시 DB 저장 → 프론트가 폴링으로 확인.

### 2.2 백엔드 처리 흐름

```
1. 요청 수신 (job_ids, mode, target_job_id)
   ↓
2. Supabase에서 각 영상의 RecipeJSON 조회
   ↓
3. 구조 비교 데이터 계산 (로컬 — Gemini 호출 없음)
   - StructureComparison 생성
   - AppealComparison.by_type 생성
   ↓
4. Gemini API 호출 (1회)
   - 입력: 2~3개 RecipeJSON + mode + target_job_id
   - 출력: summary + insights + appeal_comparison.strategy_summary
   - 모드에 따라 프롬프트 분기
   ↓
5. CrossAnalysisJSON 조립
   ↓
6. Supabase compare_jobs 테이블에 저장
   ↓
7. 상태 업데이트 (processing → completed)
```

### 2.3 Gemini 프롬프트 설계

#### 공통 입력
```
다음은 숏폼 마케팅 영상 2개(또는 3개)의 분석 결과(RecipeJSON)입니다.

영상 A: {RecipeJSON_A 요약}
영상 B: {RecipeJSON_B 요약}
(영상 C: {RecipeJSON_C 요약})
```

RecipeJSON 전체를 넣으면 토큰이 과다하므로, **요약본**을 구성하여 전달:
```typescript
// 각 RecipeJSON에서 Gemini에 전달할 필드
{
  identity: { name, brand, category_ko, platform, target_audience },
  meta: { duration, audio, human_presence, product_exposure_pct, product_first_appear },
  summary: { strategy },
  style: { primary, secondary, distribution },
  script: { flow_order, alpha_summary, blocks_count: blocks.length },
  product: { claims_summary: 유형별_비율, purchase_reasons, core_selling_point },
  engagement: { 
    hook_strength, hook_type, hook_reason,
    hook_scan: { first_3s, first_8s },
    share_triggers, comment_triggers, rewatch_triggers
  },
  evaluation: { 
    summary, core_persuasion, 
    checklist_score: passed_count/total,
    strengths: 상위_3개,
    improvements: 상위_3개
  },
  visual: { rhythm: { total_cuts, avg_cut_duration, cut_rhythm, tempo_level, attention_arc } }
}
```

#### 모드 A (패턴 추출) 프롬프트

```
[지시]
위 영상들의 **공통 성공 패턴**을 분석하세요.

다음 JSON 형식으로 한국어로 응답하세요:
{
  "summary": {
    "headline": "이 영상들의 공통 성공 공식 한 줄 요약",
    "description": "2~3문장 상세 요약"
  },
  "insights": {
    "commonalities": [
      {
        "title": "공통점 제목",
        "finding": "발견 사항 (현재 상태)",
        "implication": "시사점 (왜 이것이 효과적인지, 어떻게 활용할 수 있는지)",
        "evidence": "구체적 수치 근거",
        "category": "hook | structure | appeal | style | rhythm | engagement"
      }
    ],
    "differences": [
      // 동일 구조 — 차이점은 참고 수준으로 2~3개
    ]
  },
  "appeal_strategy_summary": "소구 전략 비교 요약 한 줄"
}

[규칙]
- commonalities를 3~5개 도출하세요 (핵심만).
- differences는 2~3개, "참고할 만한 차이"로 제한하세요.
- headline은 반드시 한 문장으로.
- evidence에는 반드시 구체적 수치를 포함하세요.
- 모든 텍스트는 한국어로 작성하세요.
```

#### 모드 B (벤치마크) 프롬프트

```
[지시]
영상 {target_video_name}을 개선하기 위해, 다른 영상과의 **차이점**을 분석하세요.

기준 영상 (개선 대상): 영상 {A/B/C 중 target}
비교 영상: 나머지 영상

다음 JSON 형식으로 한국어로 응답하세요:
{
  "summary": {
    "headline": "[대상 영상]이 개선해야 할 핵심 한 줄 요약",
    "description": "2~3문장 상세 요약"
  },
  "insights": {
    "differences": [
      {
        "title": "차이점 제목 (예: '훅 유형의 차이')",
        "finding": "대상 영상은 ___인 반면, 비교 영상은 ___이다",
        "implication": "대상 영상이 개선하려면 ___을 고려해야 한다",
        "evidence": "구체적 수치 근거",
        "category": "hook | structure | appeal | style | rhythm | engagement"
      }
    ],
    "commonalities": [
      // 동일 구조 — "이것은 유지해도 좋은 점" 2~3개
    ]
  },
  "appeal_strategy_summary": "소구 전략 비교 요약 한 줄"
}

[규칙]
- differences를 3~5개 도출하세요. 개선 가능한 항목 중심.
- commonalities는 2~3개, "유지할 강점"으로 제한하세요.
- implication은 반드시 구체적 개선 방향을 포함하세요.
- headline에는 대상 영상의 제품명을 포함하세요.
- evidence에는 반드시 구체적 수치를 포함하세요.
- 모든 텍스트는 한국어로 작성하세요.
```

### 2.4 DB 스키마

기존 `compare_jobs` 테이블을 활용하거나 확장:

```sql
-- compare_jobs 테이블 (기존 또는 확장)
ALTER TABLE compare_jobs ADD COLUMN IF NOT EXISTS cross_analysis_json jsonb;
ALTER TABLE compare_jobs ADD COLUMN IF NOT EXISTS mode text;           -- "pattern" | "benchmark"
ALTER TABLE compare_jobs ADD COLUMN IF NOT EXISTS target_job_id uuid;  -- 벤치마크 대상
```

저장 시:
```typescript
{
  id: uuid,
  user_id: uuid,
  job_ids: string[],              // 비교 대상 영상 목록
  mode: "pattern" | "benchmark",
  target_job_id: uuid | null,
  status: "pending" | "processing" | "completed" | "failed",
  cross_analysis_json: CrossAnalysisJSON,   // 최종 결과
  created_at: timestamp,
  completed_at: timestamp | null,
  error_message: text | null
}
```

---

## 3. 프론트엔드 구현 명세

### 3.1 입력 페이지 (ComparePage — 기존 수정)

현재 입력 UI는 잘 돼 있으므로 **모드 선택 UI만 개선**.

**현재:**
```
개선하고 싶은 영상이 있나요?
○ 260211_수풀린_만감류_카카오_480p.mp4
○ 260116_수풀린_레드향_보정_480p.mp4
● 없음 — 패턴만 보고 싶어요
```

**개선:**
```
분석 모드를 선택하세요

┌──────────────────────────────────────────┐
│ 🔍 패턴 추출                              │
│    이 영상들의 공통 성공 공식을 찾습니다     │
└──────────────────────────────────────────┘

┌──────────────────────────────────────────┐
│ 📊 벤치마크                               │
│    특정 영상의 개선 방향을 도출합니다        │
│                                          │
│    개선 대상 영상:                         │
│    ○ 260211_수풀린_만감류_카카오_480p.mp4  │
│    ○ 260116_수풀린_레드향_보정_480p.mp4    │
└──────────────────────────────────────────┘
```

**구현 노트:**
- 모드 선택을 카드형 UI로 변경 — 각 모드의 목적을 명확하게 전달
- "벤치마크" 선택 시 하위에 개선 대상 영상 라디오 버튼 표시
- "패턴 추출" 선택 시 개선 대상 선택 숨김
- 버튼 텍스트: "비교 리포트 생성" → "크로스 분석 시작"

### 3.2 리포트 페이지 (CompareReportPage — 재구성)

#### 전체 레이아웃

```
┌─────────────────────────────────────────────────┐
│ 크로스 분석 리포트                                │
│ 모드: 패턴 추출 (또는 벤치마크) · 2개 영상         │
│                                                 │
│ [영상A 썸네일] 딸기 3종 · 수풀림                   │
│ [영상B 썸네일] 만감류 · 수풀림                     │
├─────────────────────────────────────────────────┤
│                                                 │
│ ❶ 비교 요약                                     │
│                                                 │
│ ❷ 공통점 / 차이점                                │
│                                                 │
│ ❸ 구조 비교                                     │
│                                                 │
│ ❹ 소구 비교                                     │
│                                                 │
└─────────────────────────────────────────────────┘
```

탭 없이 **단일 스크롤 페이지**. 이유:
- 크로스 분석은 정보량이 단일 분석보다 적음
- 위→아래 스크롤로 자연스럽게 읽히는 구조
- 탭으로 쪼개면 "비교 요약"과 "구조 비교"를 오가며 봐야 하는 불편

#### 상단: 리포트 헤더

**데이터 소스:** `CrossAnalysisJSON.videos[]`, `mode`

**UI:**
```
┌─────────────────────────────────────────────────┐
│ 🔀 크로스 분석 리포트                             │
│                                                 │
│ 모드: 🔍 패턴 추출  ·  2개 영상                   │
│                                                 │
│ ┌────────────┐  ┌────────────┐                  │
│ │ [썸네일 A]  │  │ [썸네일 B]  │                  │
│ │ 딸기 3종    │  │ 만감류      │                  │
│ │ 수풀림·식품  │  │ 수풀림·식품  │                  │
│ │ 34초·tiktok│  │ 38초·tiktok│                  │
│ └────────────┘  └────────────┘                  │
└─────────────────────────────────────────────────┘
```

**벤치마크 모드일 때:**
```
│ 모드: 📊 벤치마크  ·  개선 대상: 딸기 3종         │
│                                                 │
│ ┌─────────────────┐  ┌────────────┐             │
│ │ [썸네일 A] ⭐    │  │ [썸네일 B]  │             │
│ │ 딸기 3종 (개선대상)│  │ 만감류      │             │
│ │ 수풀림·식품       │  │ 수풀림·식품  │             │
│ └─────────────────┘  └────────────┘             │
```

**구현 노트:**
- 개선 대상 영상에 ⭐ 또는 테두리 강조
- 각 영상 카드 클릭 → 해당 영상의 단일 분석 리포트로 이동 (링크)
- 3개 영상이면 카드 3개 나란히

---

#### ❶ 비교 요약

**데이터 소스:** `CrossAnalysisJSON.summary`

**UI:**
```
┌─────────────────────────────────────────────────┐
│ 💡 핵심 발견                                     │
│                                                 │
│ "두 영상은 가격 앵커링 훅과 신뢰 소구 반복이라는   │
│  공통 공식을 사용하며, 빠른 편집 리듬으로          │
│  시청자 이탈을 방지하고 있습니다."                 │
│                                                 │
│ 이 식품 카테고리 영상들은 강력한 훅으로 시작하여    │
│ 차별점과 장점을 반복 배치하고, CTA로 마무리하는    │
│ 구조를 공유합니다. 평균 22컷의 빠른 편집과 높은    │
│ 시각 변화량이 몰입도를 유지하는 핵심 요인입니다.    │
└─────────────────────────────────────────────────┘
```

**구현 노트:**
- `summary.headline`을 강조 카드로 표시 (레시피탭 CoreFormulaCard와 동일 스타일)
- `summary.description`은 headline 아래에 본문 텍스트
- 이 섹션이 리포트 전체의 "한눈에 결론" 역할

---

#### ❷ 공통점 / 차이점

**데이터 소스:** `CrossAnalysisJSON.insights`

**모드 A (패턴 추출) UI:**
```
┌─────────────────────────────────────────────────┐
│ 🟢 공통 패턴                                     │
│                                                 │
│ ┌───────────────────────────────────────────┐   │
│ │ 1. 강력한 훅으로 시작하는 공통 구조          │   │
│ │                                           │   │
│ │ 발견: 두 영상 모두 strong 등급의 훅으로      │   │
│ │ 시작하며, 차별점을 반복 배치하고 CTA로       │   │
│ │ 마무리합니다.                               │   │
│ │                                           │   │
│ │ 시사점: 이 카테고리에서 강력한 훅 + 차별점   │   │
│ │ 반복은 검증된 구조입니다. 새 영상 제작 시    │   │
│ │ 이 구조를 기본 프레임으로 활용할 수 있습니다. │   │
│ │                                           │   │
│ │ 근거: 영상 A 훅 강도: strong (첫 3초 변화량  │   │
│ │ 50.5), 영상 B 훅 강도: strong (40.5)       │   │
│ │                                  🏷️ 구조  │   │
│ └───────────────────────────────────────────┘   │
│                                                 │
│ ┌───────────────────────────────────────────┐   │
│ │ 2. 빠른 편집 리듬으로 몰입 유지              │   │
│ │ ...                                       │   │
│ └───────────────────────────────────────────┘   │
│                                                 │
│ ┌───────────────────────────────────────────┐   │
│ │ 3. 신뢰와 기능을 결합한 소구 전략            │   │
│ │ ...                                       │   │
│ └───────────────────────────────────────────┘   │
│                                                 │
│                                                 │
│ 📌 참고할 차이점                                 │
│                                                 │
│ ┌───────────────────────────────────────────┐   │
│ │ 1. 훅 유형의 차이                           │   │
│ │ 영상 A는 curiosity형, 영상 B는 benefit형     │   │
│ │ ...                                       │   │
│ └───────────────────────────────────────────┘   │
└─────────────────────────────────────────────────┘
```

**모드 B (벤치마크) UI:**
```
┌─────────────────────────────────────────────────┐
│ 🔴 개선 포인트                                   │
│                                                 │
│ ┌───────────────────────────────────────────┐   │
│ │ 1. 훅 유형 변경 검토                        │   │
│ │                                           │   │
│ │ 발견: [딸기 3종]은 curiosity형 훅을          │   │
│ │ 사용하는 반면, [만감류]는 benefit형 훅으로    │   │
│ │ 더 직접적인 가치를 전달합니다.               │   │
│ │                                           │   │
│ │ 개선 방향: benefit형 훅으로 변경하면          │   │
│ │ 첫 3초 이탈률을 줄일 수 있습니다.            │   │
│ │                                           │   │
│ │ 근거: [딸기 3종] 첫 3초 변화량 50.5 vs      │   │
│ │ [만감류] 40.5                              │   │
│ │                                  🏷️ 훅   │   │
│ └───────────────────────────────────────────┘   │
│                                                 │
│                                                 │
│ 🟢 유지할 강점                                   │
│                                                 │
│ ┌───────────────────────────────────────────┐   │
│ │ 1. 빠른 편집 리듬은 유지                     │   │
│ │ ...                                       │   │
│ └───────────────────────────────────────────┘   │
└─────────────────────────────────────────────────┘
```

**구현 노트:**
- 모드에 따라 섹션 순서와 제목이 달라짐:
  - 모드 A: "🟢 공통 패턴" (메인) → "📌 참고할 차이점" (부가)
  - 모드 B: "🔴 개선 포인트" (메인) → "🟢 유지할 강점" (부가)
- 각 InsightItem은 카드형 UI
- `category`를 태그로 표시 (우측 하단, 🏷️ + 카테고리명)
- 카테고리 한국어 라벨:
  ```typescript
  const INSIGHT_CATEGORY_LABELS: Record<InsightCategory, string> = {
    hook: "훅",
    structure: "구조",
    appeal: "소구",
    style: "스타일",
    rhythm: "편집 리듬",
    engagement: "참여도"
  };
  ```

---

#### ❸ 구조 비교

**데이터 소스:** `CrossAnalysisJSON.structure_comparison`

**UI:**
```
┌─────────────────────────────────────────────────┐
│ 📊 구조 비교                                     │
│                                                 │
│ ┌────────────┬──────────────┬──────────────┐    │
│ │ 항목        │ 영상 A       │ 영상 B       │    │
│ │            │ 딸기 3종      │ 만감류        │    │
│ ├────────────┼──────────────┼──────────────┤    │
│ │ 길이(초)    │ 34초          │ 38초 ★       │    │
│ │ 컷 수      │ 22 ★          │ 22 ★         │    │
│ │ 훅 유형    │ curiosity     │ benefit      │    │
│ │ 훅 강도    │ strong        │ strong       │    │
│ │ 첫 3초     │ 50.5 ★       │ 40.5         │    │
│ │ 블록 순서   │ hook→hook→   │ hook→promo→  │    │
│ │            │ pain_point→..│ social_proof→│    │
│ │ 소구 분포   │ trust 44%    │ experience   │    │
│ │            │ comp 44%     │ 44%, trust   │    │
│ │            │ func 11%     │ 22%...       │    │
│ │ 컷 평균    │ 1.58초        │ 1.75초 ★     │    │
│ │ 변화량 평균 │ 52.6 ★       │ 45.9         │    │
│ │ 제품 노출률 │ 95%          │ 88%          │    │
│ │ 주 스타일   │ promotion    │ promotion    │    │
│ └────────────┴──────────────┴──────────────┘    │
│                                                 │
│ ★ = 해당 항목에서 우위 (hover 시 판단 근거 툴팁)   │
└─────────────────────────────────────────────────┘
```

**구현 노트:**
- 현재 파트 1 테이블과 유사하되, **위치가 ❶❷ 아래**로 이동
- ★ 표시에 **툴팁 추가**: `winner_reason`을 hover/tap 시 표시
  - 예: ★ hover → "변화량이 높을수록 시청자 몰입도가 높아 시각적 자극이 강합니다"
- 양쪽 값이 동일하면 ★ 없음
- `winner_video_id`가 null인 항목(우열 판단 불가)은 ★ 없음
- 블록 순서, 소구 분포 등 긴 텍스트는 셀 내에서 줄바꿈 허용
- 3개 영상이면 열 3개
- **벤치마크 모드**: 개선 대상 영상 열에 배경색 또는 헤더 강조

---

#### ❹ 소구 비교

**데이터 소스:** `CrossAnalysisJSON.appeal_comparison`

**UI:**
```
┌─────────────────────────────────────────────────┐
│ 🎯 소구 전략 비교                                │
│                                                 │
│ "영상 A는 신뢰(44%)와 성분(44%) 중심,            │
│  영상 B는 경험(44%)과 신뢰(22%) 중심의            │
│  소구 전략을 사용합니다."                         │
│                                                 │
│ ┌─────────────────────────────────────────────┐ │
│ │         │ 영상 A (딸기 3종)│ 영상 B (만감류)  │ │
│ ├─────────┼────────────────┼───────────────┤ │
│ │ 신뢰/권위│ ████████ 44%   │ ████ 22%      │ │
│ │         │ "백화점 납품     │ "카카오 선물하기 │ │
│ │         │  특품이자..."    │  1등..."       │ │
│ ├─────────┼────────────────┼───────────────┤ │
│ │ 성분/원료│ ████████ 44%   │ ██ 11%        │ │
│ │         │ "품종만 엄선하여 │ "제주 특산      │ │
│ │         │  담았으며..."    │  감귤..."       │ │
│ ├─────────┼────────────────┼───────────────┤ │
│ │ 체험/후기│ —              │ ████████ 44%  │ │
│ │         │                │ "한 번에 맛볼   │ │
│ │         │                │  수 있는..."    │ │
│ ├─────────┼────────────────┼───────────────┤ │
│ │ 가격/가치│ ██ 11%         │ ███ 17%       │ │
│ │         │ "10만 원이 넘지만│ "합리적인      │ │
│ │         │  현재 2만원대에."│  가격에..."     │ │
│ ├─────────┼────────────────┼───────────────┤ │
│ │ 기능/효과│ ██ 11%         │ █ 6%          │ │
│ │         │ "복숭아 향이     │ "비타민C가     │ │
│ │         │  터지는..."     │  풍부한..."     │ │
│ └─────────┴────────────────┴───────────────┘ │
└─────────────────────────────────────────────────┘
```

**구현 노트:**
- 상단에 `appeal_comparison.strategy_summary` 텍스트 표시
- 소구 유형별 행: 비율 막대 + 퍼센트 + 대표 소구 텍스트
- 한쪽 영상에 해당 소구가 없으면 "—" 표시
- 비율 막대의 최대 너비는 각 열 내에서 비율에 맞게 (50% = 열 절반)
- 소구 유형 정렬: 두 영상 통틀어 비율이 높은 순서
- 3개 영상이면 열 3개

---

## 4. 현재 대비 변경 사항 정리

| 영역 | 현재 | 변경 | 이유 |
|------|------|------|------|
| **입력 - 모드 선택** | 라디오 버튼 ("개선 영상 있나요?") | 카드형 모드 선택 (패턴 추출 / 벤치마크) | 모드의 목적을 명확하게 전달 |
| **입력 - 버튼** | "비교 리포트 생성" | "크로스 분석 시작" | 메뉴명과 일치 |
| **출력 - 순서** | 테이블 → 소구 → AI코칭 | 요약(서사) → 인사이트(서사) → 테이블(근거) → 소구(근거) | 서사 먼저, 데이터 나중 |
| **출력 - AI 코칭** | 최하단, 영어 출력 | 최상단(❶❷), 한국어, 모드별 강조점 분기 | 가장 가치 있는 내용을 먼저 |
| **출력 - 소구 비교** | 미작동 | 유형별 표현 방식 비교 테이블 | 핵심 비교 가치 복원 |
| **출력 - ★ 표시** | 의미 불명확 | 툴팁으로 우위 판단 근거 제공 | 해석 가능하게 |
| **출력 - 모드 분기** | 없음 (동일 출력) | A: 공통점 메인 / B: 차이점 메인 | 모드 선택의 의미 부여 |
| **출력 - 구조** | 3개 파트 | 4개 섹션 (단일 스크롤) | 탭 불필요, 자연스러운 읽기 흐름 |
| **백엔드 - 프롬프트** | 단일 프롬프트 (모드 무관) | 모드별 프롬프트 분기 | 강조점 다르게 |
| **백엔드 - 출력** | 비구조화 텍스트 | CrossAnalysisJSON (구조화) | 프론트에서 일관된 렌더링 |

---

## 5. 신규 컴포넌트 목록

| # | 컴포넌트 | 위치 | 데이터 소스 | 예상 공수 |
|---|---------|------|-----------|----------|
| 1 | **CrossReportHeader** | 상단 | videos[], mode | 3~4시간 |
| 2 | **CrossSummaryCard** | ❶ | summary | 2~3시간 |
| 3 | **InsightCard** | ❷ | insights.commonalities[], differences[] | 5~6시간 |
| 4 | **StructureComparisonTable** | ❸ | structure_comparison | 4~5시간 (기존 테이블 리팩토링) |
| 5 | **AppealComparisonTable** | ❹ | appeal_comparison | 5~6시간 |
| 6 | **ModeSelector** | 입력 페이지 | — | 3~4시간 |

**총 프론트엔드 신규 개발: 6개 컴포넌트, 약 22~28시간 (3~4일)**

---

## 6. 백엔드 작업 목록

| # | 작업 | 예상 공수 |
|---|------|----------|
| 1 | CrossAnalysisJSON 스키마 정의 (Pydantic 모델) | 3~4시간 |
| 2 | RecipeJSON → Gemini 요약본 추출 함수 | 2~3시간 |
| 3 | 구조 비교 데이터 계산 (로컬) | 3~4시간 |
| 4 | 소구 비교 데이터 계산 (로컬) | 2~3시간 |
| 5 | Gemini 프롬프트 (모드 A: 패턴) | 2~3시간 |
| 6 | Gemini 프롬프트 (모드 B: 벤치마크) | 2~3시간 |
| 7 | CrossAnalysisJSON 조립 | 2~3시간 |
| 8 | DB 스키마 확장 + 저장 로직 | 1~2시간 |
| 9 | API 엔드포인트 수정 (mode, target_job_id 추가) | 1~2시간 |
| 10 | 언어 버그 수정 (영어→한국어) | 1시간 |

**총 백엔드: 약 20~28시간 (3~4일)**

---

## 7. 구현 순서 (권장)

### Phase 1: 백엔드 (3~4일)
1. CrossAnalysisJSON 스키마 정의
2. RecipeJSON 요약본 추출 함수
3. 구조 비교 + 소구 비교 로컬 계산
4. Gemini 프롬프트 (모드 A/B)
5. JSON 조립 + DB 저장
6. API 엔드포인트 수정
7. 언어 버그 수정

### Phase 2: 프론트엔드 (3~4일)
8. ModeSelector (입력 페이지)
9. CrossReportHeader
10. CrossSummaryCard (❶)
11. InsightCard (❷)
12. StructureComparisonTable (❸)
13. AppealComparisonTable (❹)

### Phase 3: 통합 + 테스트 (1일)
14. 백엔드-프론트 연동
15. 모드 A/B 각각 테스트
16. 2개/3개 영상 각각 테스트
17. 한국어 출력 확인

**총 예상 공수: 7~9일**

---

## 8. 데이터 없음(null/빈 배열) 처리 규칙

| 상황 | 처리 |
|------|------|
| `summary.headline`이 null | ❶ 비교 요약 섹션 숨김 (비정상 — 에러 처리) |
| `insights.commonalities`가 빈 배열 | "공통 패턴" 섹션 숨기고 차이점만 표시 |
| `insights.differences`가 빈 배열 | "차이점" 섹션 숨기고 공통점만 표시 |
| `appeal_comparison.strategy_summary`가 null | 소구 비교 상단 요약 텍스트 숨김 |
| `appeal_comparison.by_type`에서 양쪽 모두 0%인 소구 유형 | 해당 행 숨김 |
| `structure_comparison.items[]`에서 `winner_video_id`가 null | ★ 표시 안 함 |
| 특정 영상의 RecipeJSON 필드가 null | 해당 셀에 "—" 표시 |

---

*이 명세서는 크로스 분석의 백엔드(CrossAnalysisJSON 생성) 및 프론트엔드(리포트 표시)를 구현하기 위한 상세 가이드입니다. 단일 분석 리포트 명세(`WAKALAB_REPORT_IMPL_SPEC.md`)와 메뉴 가이드(`WAKALAB_MENU_GUIDE.md`)를 함께 참조하세요.*
