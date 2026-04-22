# R89: 프론트엔드 리디자인 — Pipeline V3 데이터 반영

## 목적
백엔드 Pipeline V3 완료 후 변경된 데이터 구조를 프론트엔드에 반영한다.
4탭 구조(진단/타임라인/코칭/상세)는 R81-A에서 이미 완료 — 이번에는 **타입 동기화 + 각 탭 내용 업데이트**.

## 현재 상태
- 4탭: TabDiagnosis / TabTimeline / TabCoaching / TabDetail (존재)
- 기존 컴포넌트: HookAnalysisV3, UnifiedTimeline, BlockCards 등 다수
- **문제**: 프론트 타입(`types/recipe.ts`)이 백엔드 스키마(`core/schemas/`)와 불일치

## 참조 문서
- `core/schemas/recipe.py` — RecipeJSON 백엔드 스키마 (source of truth)
- `core/schemas/pipeline.py` — Phase별 입출력 스키마
- `core/schemas/evaluation.py` — P13 EvaluationOutput
- `core/schemas/enums.py` — 전체 enum 정의
- `docs/PIPELINE_V3_FINAL.md` — 파이프라인 구조 설계
- `docs/HOOK_ANALYSIS_DESIGN.md` — 훅 분석 설계

---

## Task 1: types/recipe.ts 타입 동기화

**목표**: `core/schemas/recipe.py` + `core/schemas/pipeline.py` + `core/schemas/evaluation.py`와 1:1 매칭

### 1-A. 추가할 타입

```typescript
// ── HookFacts (recipe.py → RecipeJSON.hook_analysis) ──
export interface HookFacts {
  has_narration: boolean;
  script_hook_type: string | null;
  visual_hook_type: string | null;
  hook_end_sec: number | null;
  hook_summary: string;
  hook_promise: string;
  weakness: string | null;
  // 대본 팩트
  first_sentence_length: number | null;
  first_block_end_sec: number | null;
  first_block_text: string | null;
  alpha_emotion: string | null;
  alpha_structure: string | null;
  alpha_connection: string | null;
  // 영상 팩트
  has_text_at_0s: boolean;
  has_person_at_0s: boolean;
  has_product_at_0s: boolean;
  shot_type_at_0s: string | null;
  text_content_at_0s: string | null;
  text_position_at_0s: string | null;
  blank_start: boolean;
  // 에너지 팩트
  first_frame_edge_diff: number;
  first_3s_visual_energy_avg: number;
  overall_visual_energy_avg: number;
  first_3s_vs_overall_ratio: number;
  scene_cuts_in_first_3s: number;
  // 일관성
  hook_to_body_consistency: boolean | null;
}

// ── RiskZone (recipe.py → RecipeJSON.risk_zones) ──
export interface RiskZone {
  time_range: [number, number];
  risk_level: 'high' | 'medium' | 'low';
  reason: string;
}
```

### 1-B. RecipeBlock에 필드 추가

```typescript
export interface RecipeBlock {
  // 기존 필드 유지 +
  word_indices: number[];      // 추가 (STT word 인덱스)
  position_slot: string | null; // 추가 (hook/early/middle/late/close)
  hook_zone: boolean;           // 추가 (훅 구간 여부)
}
```

### 1-C. ProductClaim 확장

```typescript
export interface ProductClaim {
  type: string;
  text: string;
  confidence: number;
  // Pipeline V3 확장 필드 (모두 optional)
  sub_type?: string;
  claim?: string;
  evidence?: string;
  objectivity?: string;
  strategy?: string;
  level?: string;           // ClaimLevel: category/product/proof/offer/urgency
  appeal_direction?: string; // AppealDirection: advantage/differentiation/...
}
```

### 1-D. ClaimGroup 확장

```typescript
export interface ClaimGroup {
  type: string;
  claims: ProductClaim[];
  weight: number;
  // Pipeline V3 확장 필드 (모두 optional)
  group_id?: string;
  theme?: string;
  core_message?: string;
  mention_count?: number;
}
```

### 1-E. RecipeProduction 수정

```typescript
export interface RecipeProduction {
  dominant_shot_type: ShotType;
  text_usage: TextUsage;
  // ❌ dominant_color_tone 삭제 (백엔드에 없음)
}
```

### 1-F. EvaluationOutput 수정

```typescript
export interface EvaluationOutput {
  summary: string;
  strengths: Array<{ fact: string; comment: string }>;
  improvements: Array<{ fact: string; comment: string; suggestion: string }>;
  positioning: Record<string, unknown>;
  block_evaluations: BlockEvaluation[];
  core_persuasion: string;
  // ❌ 삭제 (R88에서 각 Phase로 이관 완료):
  //   hook_analysis, risk_zones, engagement_triggers, scene_evaluations
}
```

### 1-G. RecipeJSON 최상위 수정

```typescript
export interface RecipeJSON {
  schema_version: string;
  summary: RecipeSummary;
  identity: RecipeIdentity;
  style: RecipeStyleInfo;
  scenes: RecipeScene[];
  product: RecipeProduct;
  script: RecipeScript;
  visual: RecipeVisual;
  engagement: RecipeEngagement;
  meta: RecipeMeta;
  risk_zones: RiskZone[];            // 추가 (P12에서 계산)
  hook_analysis: HookFacts | null;   // 추가 (P12에서 조합)
  evaluation: EvaluationOutput | null;
  pipeline: PipelineInfo;
}
```

### 1-H. SegmentEval 타입 삭제 또는 미사용 처리

현재 `types/recipe.ts`에 `SegmentEval` export가 있으면 유지하되, 실제로 사용되는 곳이 없으면 삭제.

### 수용 기준
- [ ] `types/recipe.ts`가 `core/schemas/recipe.py`와 필드 수준 1:1 매칭
- [ ] npm run build 통과

---

## Task 2: 기존 컴포넌트의 (evaluation as any) 패턴 제거

현재 여러 컴포넌트에서 `(data.evaluation as any)?.hook_analysis`, `(data.engagement as any)?.retention_analysis` 등 unsafe 접근 사용 중.

### 수정 대상 및 변경 내용

#### 2-A. HookAnalysisV3.tsx — 전면 재작성
- **현재**: `(data.evaluation as any)?.hook_analysis` → 이전 P13 감상평 데이터 참조
- **변경**: `data.hook_analysis` (HookFacts 타입) 참조로 변경
- **표시 내용**:
  ```
  🎯 훅 분석
  ┌────────────────────────────────────────────┐
  │ 대본 훅: {script_hook_type} 뱃지          │
  │ 영상 훅: {visual_hook_type} 뱃지          │
  │ 훅 구간: 0 ~ {hook_end_sec}초             │
  │                                            │
  │ 💬 {hook_summary}                          │
  │ 🎯 약속: {hook_promise}                    │
  │ ⚠️ 약점: {weakness}  (null이면 미표시)     │
  │                                            │
  │ ┌─ 첫 3초 팩트 ────────────────────────┐   │
  │ │ 인물: ✅/❌  제품: ✅/❌  자막: ✅/❌  │   │
  │ │ 빈 화면: ✅/❌  씬 컷: N회            │   │
  │ │ 에너지: {first_3s_visual_energy_avg}  │   │
  │ │ vs 전체: ×{first_3s_vs_overall_ratio} │   │
  │ └──────────────────────────────────────┘   │
  └────────────────────────────────────────────┘
  ```
- **훅 유형 한글 매핑 (하드코딩 OK)**:
  ```typescript
  const SCRIPT_HOOK_KO: Record<string, string> = {
    pain_trigger: '결핍/고통',
    belief_break: '상식 반전',
    specific_number: '숫자 제시',
    provocative: '도발/금지어',
    curiosity_gap: '궁금증 유발',
    authority_intro: '전문가 소개',
    target_callout: '타겟 지목',
    story_open: '스토리 시작',
    result_first: '결과 먼저',
  };
  const VISUAL_HOOK_KO: Record<string, string> = {
    face_closeup: '인물 클로즈업',
    text_first: '자막 먼저',
    product_reveal: '제품 등장',
    action_start: '동작 시작',
    before_after: '비포/애프터',
    scene_change: '빠른 씬 전환',
    static_talk: '정적 화면',
    pattern_break: '패턴 깨기',
  };
  ```

#### 2-B. TabDetail.tsx — HookDetailSection 수정
- **현재**: `data.evaluation?.hook_analysis` + `(data.engagement as any)?.retention_analysis?.hook_scan`
- **변경**: `data.hook_analysis` (HookFacts) 참조
- hook_scan 관련 코드 삭제 (P9 ENGAGE는 삭제됨, hook_scan 더 이상 없음)
- HookFacts의 상세 필드를 아코디언으로 표시:
  - 대본 분석: first_block_text, first_sentence_length, alpha_emotion/structure/connection
  - 영상 분석: shot_type_at_0s, text_content_at_0s, text_position_at_0s
  - 일관성: hook_to_body_consistency

#### 2-C. TabDiagnosis.tsx — 안전한 타입 참조
- `(evaluation as any)?.recipe_eval` → recipe_eval이 EvaluationOutput에 없으면 해당 섹션 자체를 optional 처리
- `(evaluation as any)?.structure` → 동일하게 optional 처리
- **주의**: recipe_eval과 structure는 현재 P13에서 생성하지 않는 필드일 수 있음. `(evaluation as any)` 패턴을 유지하되, 데이터 없으면 graceful하게 미표시

#### 2-D. TabCoaching.tsx → CoachingCard.tsx — 동일 패턴
- `(evaluation as any)?.recipe_eval`, `(evaluation as any)?.structure` → 있으면 표시, 없으면 미표시
- `(data.engagement as any)` 패턴 삭제

### 수용 기준
- [ ] `as any` 패턴이 가능한 제거되거나, 정당한 경우만 남음
- [ ] 기존 리포트(hook_analysis 없는 구 데이터)에서 에러 없이 렌더링
- [ ] 새 데이터(hook_analysis 있는)에서 정상 표시
- [ ] npm run build 통과

---

## Task 3: UnifiedTimeline에 Hook Zone + risk_zones 오버레이

### 현재 상태
- `UnifiedTimeline.tsx` (12,893B) — 4층 타임라인 (씬/블록/에너지/어텐션)
- Hook Zone, risk_zones 미표시

### 변경 내용

#### 3-A. Hook Zone 영역 표시
- `data.hook_analysis?.hook_end_sec` 있으면 타임라인 위에 빨간 반투명 영역
- 범위: `0 ~ hook_end_sec` (보통 0~3.5초)
- 스타일: `bg-red-500/10 border-l-2 border-red-400`
- 클릭 → HookAnalysisV3 컴포넌트로 스크롤 (또는 확장)

#### 3-B. risk_zones 오버레이
- `data.risk_zones` 배열 순회
- 각 risk_zone의 `time_range`를 타임라인 위에 노란/빨간 반투명 영역으로 표시
- 색상: `risk_level === 'high' ? 'bg-red-500/15' : 'bg-yellow-500/15'`
- 호버 시 툴팁: `{reason}`

#### 3-C. 위치
- 기존 4층 위에 오버레이 (position: absolute)
- z-index: 씬/블록 바 아래, 클릭 영역 위

### 수용 기준
- [ ] Hook Zone이 빨간 영역으로 표시
- [ ] risk_zones가 노란/빨간 영역으로 표시
- [ ] hook_analysis/risk_zones 없는 기존 데이터에서 에러 없음
- [ ] 모바일 반응형 유지
- [ ] npm run build 통과

---

## Task 4: BlockCards에 position_slot 뱃지

### 현재 상태
- `BlockCards.tsx` (15,367B) — 블록 카드 목록
- position_slot, hook_zone 미표시

### 변경 내용

#### 4-A. position_slot 뱃지 추가
- 각 블록 카드 헤더에 `position_slot` 뱃지 표시
- 한글 매핑:
  ```typescript
  const POSITION_SLOT_KO: Record<string, { label: string; color: string }> = {
    hook: { label: '훅', color: 'bg-red-100 text-red-700' },
    early: { label: '도입', color: 'bg-orange-100 text-orange-700' },
    middle: { label: '중반', color: 'bg-blue-100 text-blue-700' },
    late: { label: '후반', color: 'bg-purple-100 text-purple-700' },
    close: { label: '마무리', color: 'bg-gray-100 text-gray-700' },
  };
  ```
- position_slot이 null이면 미표시

#### 4-B. hook_zone 표시
- `block.hook_zone === true`인 블록에 좌측 보더 강조: `border-l-3 border-red-400`

### 수용 기준
- [ ] position_slot 뱃지가 블록 카드에 표시
- [ ] hook_zone 블록에 빨간 좌측 보더
- [ ] position_slot/hook_zone 없는 기존 데이터에서 에러 없음
- [ ] npm run build 통과

---

## Task 5: RecipeScene에 P_SCENE 필드 표시

### 현재 상태
- RecipeScene에 style, role, description 필드는 이미 타입에 존재
- 다만 P_SCENE 데이터(description, style, role, transition_intent)가 이전엔 비어있었고 이제 채워짐

### 변경 내용
- TabTimeline의 씬 관련 표시에서 `scene.description`, `scene.role` 있으면 표시
- UnifiedTimeline의 씬 바 호버 툴팁에 description 추가
- 씬 바에 role 기반 색상 변경 (선택적 — 데이터 확인 후)

### 수용 기준
- [ ] 씬 description이 툴팁에 표시
- [ ] description/role 없는 기존 데이터에서 에러 없음
- [ ] npm run build 통과

---

## 전역 규칙

### 하위 호환성 (최우선)
- 모든 신규 필드는 `?.` optional chaining 사용
- `hook_analysis`, `risk_zones`, `position_slot`, `hook_zone` 등 없는 기존 리포트에서 정상 렌더링
- **기존 리포트가 깨지면 실패**

### 스타일
- shadcn/ui + Tailwind + lucide-react
- 한국어 UI (하드코딩 OK — i18n 키 추가 불필요)
- 모바일 퍼스트 (기존 반응형 패턴 유지)

### 수정 금지
- `backend/` — 백엔드 수정 없음
- `core/` — 코어 수정 없음
- 기존 컴포넌트의 레이아웃 대폭 변경 금지 (필드 추가/수정만)

### 전체 수용 기준
- [ ] npm run build (vite) 통과
- [ ] 4개 탭 모두 렌더링
- [ ] hook_analysis/risk_zones 없는 기존 리포트에서 에러 없음
- [ ] 새 데이터 있는 리포트에서 정상 표시
- [ ] 모바일 반응형 유지
- [ ] git commit (메시지: "R89: frontend redesign — Pipeline V3 type sync + UI update")

---

## 파일 변경 요약

### 수정 파일
| 파일 | Task | 변경 |
|------|------|------|
| `types/recipe.ts` | T1 | HookFacts, RiskZone 추가, RecipeBlock/ProductClaim/ClaimGroup/EvaluationOutput/RecipeJSON 수정 |
| `components/Report/HookAnalysisV3.tsx` | T2-A | data.hook_analysis (HookFacts) 기반 전면 재작성 |
| `components/Report/tabs/TabDetail.tsx` | T2-B | HookDetailSection을 data.hook_analysis 참조로 수정 |
| `components/Report/tabs/TabDiagnosis.tsx` | T2-C | (evaluation as any) 패턴 안전 처리 |
| `components/Report/tabs/TabCoaching.tsx` | T2-D | CoachingCard와 동일 패턴 안전 처리 |
| `components/Report/CoachingCard.tsx` | T2-D | (engagement as any) 삭제, optional 처리 |
| `components/Report/UnifiedTimeline.tsx` | T3 | Hook Zone + risk_zones 오버레이 |
| `components/Report/BlockCards.tsx` | T4 | position_slot 뱃지 + hook_zone 보더 |

### 신규 파일: 없음 (기존 컴포넌트 수정으로 충분)

---

## 태스크 분할 (포지 투입 시)
- **R89-A**: Task 1 (타입) + Task 2 (컴포넌트 타입 안전화) — 우선 실행
- **R89-B**: Task 3 (타임라인 오버레이) + Task 4 (BlockCards 뱃지)
- **R89-C**: Task 5 (씬 필드 표시)

R89-A 먼저 완료 → 빌드 확인 → R89-B/C 순차 진행 권장.

---

## 예상 공수
- Task 1 (타입): 20분
- Task 2 (컴포넌트 수정): 1시간
- Task 3 (타임라인): 1시간
- Task 4 (BlockCards): 30분
- Task 5 (씬 필드): 20분
- **총: 3~4시간**

---
*작성: 브릿지 | 2026-03-29 19:50 KST*
*근거: core/schemas/recipe.py + pipeline.py + evaluation.py + enums.py (백엔드 source of truth)*
