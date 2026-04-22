# WakaLab 리포트 구현 명세서 (확정본)

> 작성일: 2026-03-15
> 상태: **확정 — 구현 착수 가능**
> 대상: AI 에이전트 (프론트엔드 구현)
> 기술 스택: React + Vite + TypeScript + Tailwind CSS + shadcn/ui

---

## 0. 개요

### 0.1 변경 요약
현재 4탭(요약/타임라인/코칭/구조분석) → 새 4탭(**레시피/타임라인/진단/상세 데이터**)으로 재편.

| 현재 탭 | 새 탭 | 변경 내용 |
|---------|-------|----------|
| 요약 (TabSummary) | **레시피** | 서사 중심 재구성 — 순서 변경 + 신규 섹션 |
| 타임라인 (TabTimeline) | **타임라인** | 기존 유지 + 3개 항목 추가 |
| 코칭 (TabCoaching) | **진단** | 체크리스트 추가 + 순서 재배치 |
| 구조분석 (TabStructure) | **상세 데이터** | 기존 확장 + 5개 섹션 신설 |

### 0.2 탭 이름 (i18n)
| 키 | ko | en | ja |
|----|----|----|-----|
| tab_recipe | 레시피 | Recipe | レシピ |
| tab_timeline | 타임라인 | Timeline | タイムライン |
| tab_diagnosis | 진단 | Diagnosis | 診断 |
| tab_detail | 상세 데이터 | Details | 詳細データ |

### 0.3 설계 원칙
1. **레시피탭**: 위→아래로 읽으면 "이 영상이 왜 먹히는지" 자연스럽게 이해됨
2. **타임라인탭**: 레시피가 실제로 어떻게 펼쳐지는지 초 단위 확인
3. **진단탭**: 점수 + 강점 + 개선점을 즉각적으로 판단
4. **상세 데이터탭**: 모든 분석 데이터를 접기/펼치기로 열람 (파워유저/전문가용)
5. **중복 금지**: 같은 데이터가 두 탭에 나오지 않음 (예외: 훅 강도는 레시피 ❺ + ❻에 맥락이 다르게 등장)
6. **서사 먼저, 데이터 나중**: 레시피탭에서 텍스트가 먼저, 수치는 근거로

### 0.4 데이터 전제
- 모든 데이터는 `RecipeJSON v2.0`에서 가져옴
- 백엔드 API 변경 없음 — 프론트엔드에서 recipe_json 파싱만으로 구현
- recipe_json은 `results` 테이블의 `recipe_json` (jsonb) 컬럼

---

## 1. 탭 1: 레시피

### 1.1 역할
"이 영상의 성공 공식을 한눈에 이해시키는 것."
이 탭 하나만 캡처해서 공유해도 영상의 핵심 전략이 전달되어야 한다.

### 1.2 전체 구성 (위→아래)

```
❶ 영상 헤더
❷ 핵심 공식 (한 줄 결론)
❸ 영상 구조 공식
❹ 소구 공식
❺ 훅 공식
❻ 핵심 메트릭 (4카드)
```

### 1.3 섹션 상세

---

#### ❶ 영상 헤더

**역할**: 이 영상이 무엇인지 기본 정보 제공

**데이터 소스:**
```typescript
identity.name          // "딸기 3종"
identity.brand         // "수풀림"
identity.category_ko   // "식품"
identity.sub_category_ko // "과일" (있을 경우)
identity.platform      // "tiktok"
identity.target_audience // "딸기를 좋아하는 사람이라면 누구나"
meta.duration          // 27 (초)
```

**UI 구성:**
```
┌──────────────────────────────────────────────┐
│ [영상 썸네일/플레이어]                          │
│                                              │
│  딸기 3종 · 수풀림                             │
│  식품 > 과일  ·  tiktok  ·  27초              │
│  🎯 딸기를 좋아하는 사람이라면 누구나             │
└──────────────────────────────────────────────┘
```

**구현 노트:**
- 제품명(`name`)과 브랜드(`brand`)를 `·`로 구분하여 한 줄에 표시
- `sub_category_ko`가 있으면 `category_ko > sub_category_ko` 형태, 없으면 `category_ko`만
- 영상 플레이어는 현재 요약탭의 좌측 플레이어와 동일 (기존 컴포넌트 재사용)
- `brand`가 null이면 제품명만 표시

---

#### ❷ 핵심 공식

**역할**: 이 리포트의 "한 줄 결론". 유저가 이것만 읽어도 핵심 파악 가능.

**데이터 소스:**
```typescript
evaluation.core_persuasion  // "이 영상은 가격 앵커링과 브랜드 권위를 결합하여..."
```

**UI 구성:**
```
┌──────────────────────────────────────────────┐
│ 💡 핵심 공식                                  │
│                                              │
│ "고가의 백화점 납품 특품 딸기 3종을 합리적인     │
│  2만 원대에 경험할 수 있는 독점적인 기회를       │
│  제공하는 점이 차별화된 접근 각도입니다."         │
└──────────────────────────────────────────────┘
```

**구현 노트:**
- 강조 카드 스타일 (배경색 구분, 예: 연한 blue/purple 배경)
- `core_persuasion`이 null인 경우 이 섹션 숨김
- 텍스트가 길 경우 최대 3줄까지 표시, 더 길면 "더보기"

---

#### ❸ 영상 구조 공식

**역할**: 이 영상의 뼈대(블록 배치)와 스타일 구성을 한눈에 보여줌

**데이터 소스:**
```typescript
script.flow_order       // ["hook", "differentiation", "benefit", "social_proof", "benefit", "differentiation"]
style.primary           // "promotion"
style.secondary         // "demo" (nullable)
style.distribution      // { promotion: 0.52, demo: 0.26, review: 0.15, ... }
```

**UI 구성:**
```
┌──────────────────────────────────────────────┐
│ 🏗️ 영상 구조                                 │
│                                              │
│ 훅 → 차별점 → 장점 → 사회적증거 → 장점 → 차별점 │
│                                              │
│ 🎬 스타일 구성                                │
│ 프로모션 ████████████████████  52%            │
│ 데모     ██████████           26%            │
│ 리뷰     ██████               15%            │
│ 기타     ███                   7%            │
└──────────────────────────────────────────────┘
```

**구현 노트:**
- 구조 흐름: 현재 요약탭의 `flow_order` 태그 UI 재사용 — 블록 타입별 색상 칩
- 블록 타입 한국어 라벨 매핑:
  ```typescript
  const BLOCK_LABELS: Record<string, string> = {
    hook: "훅",
    pain_point: "문제/공감",
    differentiation: "차별점",
    benefit: "장점",
    demo: "시연",
    proof: "증거",
    authority: "전문가/신뢰",
    social_proof: "사회적증거",
    promotion: "할인/혜택",
    cta: "행동유도",
    other: "기타"
  };
  ```
- 스타일 분포: 수평 막대 차트, 내림차순 정렬, 백분율 표시
- 스타일 한국어 라벨 매핑:
  ```typescript
  const STYLE_LABELS: Record<string, string> = {
    demo: "데모",
    review: "리뷰",
    problem_solution: "문제해결",
    before_after: "전후비교",
    story: "스토리",
    listicle: "리스트",
    trend_ride: "트렌드",
    promotion: "프로모션",
    sensory: "감성",
    explanation: "설명",
    visual: "시각적"
  };
  ```
- `style.secondary`가 있으면 `primary` 옆에 서브 태그로 표시

---

#### ❹ 소구 공식

**역할**: 이 영상이 어떤 소구로 설득하는지 + 왜 사야 하는지

**데이터 소스:**
```typescript
product.claims[]              // 전체 소구 목록 → 유형별 비율 계산
product.purchase_reasons[]    // ["핵심 메시지 (유형)", ...]
product.core_selling_point    // "수풀림은 백화점 납품 특품이자..."
```

**UI 구성:**
```
┌──────────────────────────────────────────────┐
│ 🎯 제품을 사야 하는 이유                       │
│                                              │
│ 가격/가치  ████████████████████  17%          │
│ • 이 제품은 따로 구매하면 10만 원이 넘지만,     │
│   현재 2만 원대에 구매할 수 있어 뛰어난         │
│   가격 혜택을 제공합니다. (value)              │
│                                              │
│ 신뢰/권위  ████████████████████████████  33%  │
│ • 백화점 납품 특품이자 카카오 선물하기 딸기      │
│   1등 브랜드에서 제공하며... (trust)            │
│                                              │
│ 성분/원료  ████████████████████████████  33%  │
│ • 현재 가장 잘 나가는 품종만 엄선하여           │
│   담았으며... (composition)                   │
│                                              │
│ 체험/후기  ████████████████████  17%          │
│ • 대한민국에서 가장 맛있는 딸기 세 종류를        │
│   한 번에... (experience)                    │
│                                              │
│ → 핵심 셀토:                                  │
│ "수풀림은 백화점 납품 특품이자 카카오 선물하기    │
│  1등 브랜드로서, 대한민국에서 가장 맛있는        │
│  프리미엄 딸기 3종을 독점적으로 엄선하여         │
│  2만 원대의 합리적인 가격으로 제공합니다."       │
└──────────────────────────────────────────────┘
```

**구현 노트:**
- 현재 요약탭의 "제품을 사야 하는 이유" 컴포넌트 **거의 그대로 재사용**
- 소구 유형별 비율 막대 + 대표 소구 텍스트 + 핵심 셀토 구조 유지
- 소구 유형 한국어 라벨 매핑:
  ```typescript
  const APPEAL_LABELS: Record<string, string> = {
    composition: "성분/원료",
    function: "기능/효과",
    experience: "체험/후기",
    trust: "신뢰/권위",
    value: "가격/가치",
    comparison: "비교/차별"
  };
  ```
- 소구 유형별 색상: 기존 색상 체계 유지 (현재 스크린샷 참고)
- `purchase_reasons`가 빈 배열이면 `claims`에서 유형별 대표 1건씩 표시

---

#### ❺ 훅 공식

**역할**: 이 영상이 시청자를 어떻게 잡는지

**데이터 소스:**
```typescript
engagement.retention_analysis.hook_strength   // "strong"
engagement.retention_analysis.hook_type       // "가격 충격형" (nullable)
engagement.retention_analysis.hook_reason     // "개별 구매 시 10만 원 이상이라는 점과..."
engagement.retention_analysis.hook_scan.first_3s // 에너지 수치
meta.product_first_appear                      // 0 (초)
```

**UI 구성:**
```
┌──────────────────────────────────────────────┐
│ 🪝 훅 분석                                   │
│                                              │
│ 강도: 강력  ·  유형: 가격 충격                  │
│                                              │
│ "개별 구매 시 10만 원 이상이라는 점과 백화점     │
│  납품 특품이 2만 원대라는 가격 비교를 통해       │
│  시청자의 이목을 강력하게 집중시킵니다."          │
│                                              │
│ 제품 첫 등장: 0초  ·  첫 3초 변화량: 14        │
└──────────────────────────────────────────────┘
```

**구현 노트:**
- `hook_strength` 표시: strong → "강력" (초록), moderate → "보통" (노랑), weak → "약함" (빨강)
- `hook_type`이 null이면 유형 표시 생략
- `hook_reason` 텍스트 최대 3줄, 더 길면 "더보기"
- 하단 메트릭은 인라인 `key: value` 형태

---

#### ❻ 핵심 메트릭 (4카드)

**역할**: 핵심 수치를 근거 데이터로 제공 (레시피의 정량적 뒷받침)

**데이터 소스:**
```typescript
engagement.retention_analysis.hook_strength   // "strong" → "강력"
visual.rhythm.attention_curve.avg             // 37
script.blocks.length                          // 6 (blocks 배열 길이)
meta.product_exposure_pct                     // 95
```

**UI 구성:**
```
┌──────────┬──────────┬──────────┬──────────┐
│ 훅 강도   │ 변화량    │ 블록 수   │ 노출률    │
│ 강력 ●   │ 37 보통  │ 6        │ 95%      │
└──────────┴──────────┴──────────┴──────────┘
```

**구현 노트:**
- **현재 요약탭의 VideoSummaryCard 메트릭카드 컴포넌트 그대로 재사용**
- 각 카드에 ⓘ 툴팁 유지 (현재와 동일)
- 변화량 기준: 50 이상 역동적(초록) / 30~50 보통(노랑) / 30 이하 이탈 위험(빨강)
- 이 섹션은 레시피탭 **최하단**에 위치 — "결론 먼저, 근거 나중" 원칙

---

### 1.4 레시피탭 vs 현재 요약탭 컴포넌트 매핑

| 레시피탭 섹션 | 현재 요약탭에서 재사용 가능한 컴포넌트 | 신규 개발 |
|-------------|--------------------------------------|----------|
| ❶ 영상 헤더 | VideoSummaryCard 상단 (제품명/태그/메타라인) | brand 표시 추가, sub_category 추가 |
| ❷ 핵심 공식 | 없음 | **신규 카드 컴포넌트** |
| ❸ 구조 공식 - 흐름 | 요약탭 하단 "구조 흐름" 태그 | 위치 이동만 |
| ❸ 구조 공식 - 스타일 | 없음 (현재 미표시) | **스타일 분포 바 차트** |
| ❹ 소구 공식 | 요약탭 "제품을 사야 하는 이유" 전체 | 그대로 재사용 |
| ❺ 훅 공식 | 구조분석탭 HookAnalysisCard (일부) | hook_type 추가, 레이아웃 조정 |
| ❻ 메트릭 4카드 | VideoSummaryCard 메트릭카드 | 그대로 재사용, 위치만 하단으로 |

**신규 개발 필요 항목: 2개** (핵심 공식 카드, 스타일 분포 바 차트)

---

## 2. 탭 2: 타임라인

### 2.1 역할
"레시피가 실제로 어떻게 펼쳐지는지 초 단위로 확인"

### 2.2 전체 구성

```
통합 타임라인 (4층)
에너지 곡선 그래프
영상 플레이어
씬별 상세 (기존 + 추가 3항목)
```

### 2.3 기존 유지 항목 (변경 없음)
- 통합 타임라인 (4층 레이어: 씬 막대 / 블록 막대 / 블록 라벨 / 소구 태그)
- 에너지 곡선 그래프 (`visual.rhythm.attention_curve.points[]`)
- 영상 플레이어 (시간 동기화, 씬별 재생 버튼)
- 씬별 상세: 썸네일 + 대사 텍스트 + 💡 코멘트 + 소구 태그 + 전략 태그 + 변화량 + 이탈 위험 코멘트

### 2.4 추가 항목

#### 추가 1: 씬별 한 줄 평가

**데이터 소스:**
```typescript
evaluation.scene_evaluations  // { "0": "설명 텍스트", "1": "설명 텍스트", ... }
```

**위치**: 각 씬 상세 카드 내, 💡 코멘트 아래

**UI:**
```
💡 훅 구간. 개별 구매 시 고가임을 강조하며 시청자의 이목 집중.
📝 "가격 반전으로 시선을 잡는 강력한 오프닝"    ← 추가
```

**구현 노트:**
- `scene_evaluations`의 키는 씬 인덱스 (문자열 "0", "1", ...)
- 각 씬 카드의 scene_id 또는 인덱스로 매칭
- 📝 아이콘으로 기존 💡 코멘트와 시각적 구분
- 텍스트가 없는 씬은 표시하지 않음

---

#### 추가 2: 화법 기법 태그

**데이터 소스:**
```typescript
script.blocks[].alpha  // { emotion: "empathy", structure: "contrast", connection: "bridge_sentence" }
```

**위치**: 각 씬 상세 카드 내, 소구 태그 아래

**UI:**
```
소구: 가격/가치 1건  신뢰/권위 1건  접기 ▴
가격/가치  이거 따로 사면 10만 원 넘어요   전략: price_anchor
신뢰/권위  백화점 납품 특품인데             전략: info_preempt

화법: 🎭 empathy · 🔄 contrast                ← 추가
```

**구현 노트:**
- `alpha` 객체에서 null이 아닌 값만 표시
- 3카테고리별 아이콘:
  ```typescript
  const ALPHA_ICONS: Record<string, string> = {
    emotion: "🎭",
    structure: "🔄",
    connection: "🔗"
  };
  ```
- 태그 칩 스타일 (소구 태그와 유사하되 색상 다르게 — 예: 회색 계열)
- 블록에 alpha가 없거나 모든 값이 null이면 표시하지 않음

---

#### 추가 3: 시각 표현 방식

**데이터 소스:**
```typescript
scenes[].visual_forms[]  // [{ form: "product_shot", method: "close_up", target: "..." }, ...]
```

**위치**: 각 씬 상세 카드 내, 변화량 위 또는 아래

**UI:**
```
변화량: 14 (평균 대비 낮음)  medium · warm
📸 product_shot · close_up                     ← 추가
→ 이 구간은 정적인 화면이 이어지고 있습니다
```

**구현 노트:**
- `visual_forms` 배열에서 form + method 조합을 태그로 표시
- form 한국어 라벨 (있으면 좋지만, 영문도 전문가 대상이라 허용):
  ```typescript
  const FORM_LABELS: Record<string, string> = {
    product_shot: "제품 샷",
    in_use: "사용 장면",
    text_overlay: "텍스트 오버레이",
    comparison: "비교",
    reaction: "리액션",
    explanation: "설명",
    lifestyle: "라이프스타일",
    transition: "전환"
  };
  ```
- `visual_forms`가 빈 배열이면 표시하지 않음
- 📸 아이콘으로 시각 표현 영역임을 구분

---

## 3. 탭 3: 진단

### 3.1 역할
"이 영상의 점수와 개선점 — 출고 점검 및 학습용"

### 3.2 전체 구성 (위→아래)

```
❶ 체크리스트 (10항목, 점수)
❷ 구조 개선안
❸ 잘한 점
❹ 핵심 개선 포인트
❺ 구간별 코칭
```

### 3.3 섹션 상세

---

#### ❶ 체크리스트 — **신규 컴포넌트**

**데이터 소스:**
```typescript
evaluation.checklist[]  // 배열, 각 항목:
// {
//   item: "첫 3초 내 시선 포착",
//   passed: true,
//   category: "hook",
//   evidence: "가격 비교를 통한 강력한 오프닝으로..."
// }
```

**UI 구성:**
```
┌──────────────────────────────────────────────┐
│ 📋 영상 진단 체크리스트              7 / 10   │
│                                              │
│ ✅ 첫 3초 내 시선 포착                        │
│    가격 비교를 통한 강력한 오프닝으로 시선 포착  │
│                                              │
│ ✅ 제품 노출 지속                              │
│    제품 노출 비중이 95%로 매우 높음            │
│                                              │
│ ❌ 명확한 CTA 포함                            │
│    영상 후반부에 명확한 구매 유도 메시지 없음    │
│                                              │
│ ✅ 소구 다양성 확보                            │
│    4개 유형의 소구가 균형있게 분포              │
│                                              │
│ ... (총 10항목)                               │
└──────────────────────────────────────────────┘
```

**구현 노트:**
- 상단 헤더: "📋 영상 진단 체크리스트" + 우측에 `passed 수 / 전체 수` (예: "7 / 10")
- 점수 색상: 8~10 초록, 5~7 노랑, 0~4 빨강
- 각 항목: ✅ (passed=true, 초록) 또는 ❌ (passed=false, 빨강) + `item` 텍스트
- `evidence`는 항목 아래에 작은 글씨 (text-sm, text-muted-foreground)
- `evidence`가 길면 2줄까지, 더 길면 "더보기"
- `category`는 현재 UI에 표시하지 않음 (내부 분류용, 향후 필터에 활용 가능)
- `checklist`가 빈 배열이면 이 섹션 전체 숨김

---

#### ❷ 구조 개선안 — 기존 코칭탭 컴포넌트 재사용

**데이터 소스:**
```typescript
evaluation.recipe_eval.current[]   // ["hook", "differentiation", "benefit", ...]
evaluation.recipe_eval.suggestion  // "훅 → 차별점 → 장점 → 사회적증거 → 증거 → 행동유도"
evaluation.recipe_eval.reason      // "현재 흐름에서 '행동 유도' 블록이..."
```

**UI**: 현재 코칭탭의 구조 개선안 UI 그대로 유지
```
✗ 현재 구조
훅 → 차별점 → 장점 → 사회적증거 → 장점 → 차별점

✓ 개선안
훅 → 차별점 → 장점 → 사회적증거 → 증거/근거 → 장점 → 행동 유도

[이유 텍스트]
```

---

#### ❸ 잘한 점 — 기존 코칭탭 컴포넌트 재사용

**데이터 소스:**
```typescript
evaluation.strengths[]  // [{ fact: "...", comment: "...", related_scenes: [0, 1] }, ...]
```

**UI**: 현재 코칭탭의 "잘한 점" UI 그대로 유지

---

#### ❹ 핵심 개선 포인트 — 기존 코칭탭 컴포넌트 재사용

**데이터 소스:**
```typescript
evaluation.improvements[]  // [{ fact: "...", comment: "...", suggestion: "...", related_scenes: [5] }, ...]
```

**UI**: 현재 코칭탭의 "핵심 개선 포인트" UI 그대로 유지

---

#### ❺ 구간별 코칭 — 기존 코칭탭 컴포넌트 재사용

**데이터 소스:**
```typescript
evaluation.structure.hook   // { scene_ids, time_range, block_types, strengths[], improvements[] }
evaluation.structure.body   // 동일 구조
evaluation.structure.cta    // 동일 구조
```

**UI**: 현재 코칭탭의 "구간별 코칭" UI 그대로 유지

**구현 노트:**
- 현재 코칭탭의 순서: 개선 포인트 → 구조 개선안 → 잘한 점 → 구간별 코칭
- 새 진단탭의 순서: **체크리스트 → 구조 개선안 → 잘한 점 → 개선 포인트 → 구간별 코칭**
- 변경 이유: 체크리스트가 "전체 점수"라 최상단, 잘한 점을 개선 포인트보다 앞에 배치 (긍정→부정 순서가 심리적으로 수용도 높음)

---

## 4. 탭 4: 상세 데이터

### 4.1 역할
"분석의 모든 디테일을 열람할 수 있는 레퍼런스. 파워유저/전문가가 깊게 들여다보는 탭."

### 4.2 전체 구성
8개 섹션, 각 섹션은 **접기/펼치기(Accordion)** 방식.
기본 상태: **전부 접힌 상태** (유저가 원하는 것만 열어봄).

```
1. 콘텐츠 포지셔닝
2. 훅 상세 분석
3. 소구 상세 분석
4. 화법 분석 (α기법)
5. 편집 리듬
6. 참여도 트리거
7. 영상 메타 정보
8. 씬별 시각 연출
```

### 4.3 공통 UI 패턴
```
┌──────────────────────────────────────────────┐
│ ▶ 1. 콘텐츠 포지셔닝                          │ ← 접힌 상태 (클릭하면 펼침)
├──────────────────────────────────────────────┤
│ ▼ 2. 훅 상세 분석                             │ ← 펼친 상태
│                                              │
│   강도: 강력  ·  유형: 가격 충격               │
│   ...                                        │
│                                              │
├──────────────────────────────────────────────┤
│ ▶ 3. 소구 상세 분석                           │
│ ...                                          │
└──────────────────────────────────────────────┘
```

**구현 노트:**
- shadcn/ui의 `Accordion` 컴포넌트 사용 (`type="multiple"`)
- 각 섹션에 번호 + 제목
- 섹션 내 데이터가 없으면 해당 섹션 숨김 (빈 Accordion 항목 방지)

### 4.4 섹션 상세

---

#### 섹션 1: 콘텐츠 포지셔닝 — 기존 구조분석탭 PositioningCard 재사용

**데이터 소스:**
```typescript
evaluation.positioning.unique_angle        // "차별 각도"
evaluation.positioning.storytelling_format  // "스토리텔링 포맷"
evaluation.positioning.why_it_works        // "왜 통하는가"
evaluation.positioning.contrast.common_belief     // "일반 인식"
evaluation.positioning.contrast.contrarian_reality // "역발상"
```

**UI**: 현재 구조분석탭의 PositioningCard 그대로 재사용
- 차별 각도
- 스토리텔링 포맷
- 왜 통하는가
- 대비 구조 (일반 인식 vs 역발상)

---

#### 섹션 2: 훅 상세 분석 — 기존 HookAnalysisCard 확장

**데이터 소스:**
```typescript
// 기존 (현재 구조분석탭에 이미 표시)
evaluation.hook_analysis.strength          // "strong"
evaluation.hook_analysis.reason            // 텍스트
evaluation.hook_analysis.first_3s_energy   // 숫자
evaluation.hook_analysis.product_appear_sec // 0

// 추가 표시 항목
engagement.retention_analysis.hook_type            // "가격 충격형"
engagement.retention_analysis.hook_scan.first_8s   // 8초 에너지 데이터
engagement.retention_analysis.hook_scan.summary    // 훅 스캔 요약 텍스트
evaluation.hook_analysis.title_hook_alignment      // 제목-훅 정합성 텍스트
```

**UI 구성:**
```
강도: 강력  ·  유형: 가격 충격

[훅 분석 텍스트 - reason]

제목-훅 정합성:
[title_hook_alignment 텍스트]

           첫 3초          첫 8초
변화량:    14              [first_8s 값]
[hook_scan.summary 텍스트]

제품 첫 등장: 0초
```

**구현 노트:**
- 기존 HookAnalysisCard에 3개 필드 추가: `hook_type`, `first_8s`, `hook_scan.summary`, `title_hook_alignment`
- `hook_type`이 null이면 생략
- `title_hook_alignment`가 null이면 생략
- `hook_scan.first_8s`가 null이면 첫 3초만 표시

---

#### 섹션 3: 소구 상세 분석 — 기존 ProductClaimsCard 확장 + ClaimGroups 신규

**데이터 소스:**
```typescript
// 기존
product.claims[]  // 개별 소구 목록

// 추가
product.claim_groups[]  // [{ group_id, type, theme, core_message, mention_count, claim_indices }, ...]
product.claims[].source     // "voice" | "visual" | "subtitle" 등
product.claims[].verifiable // true | false
```

**UI 구성:**
```
제품 노출률: 95%  ·  제품 첫 등장: 0초

소구 분포
신뢰 ████████████████  33%  4건
구성 ████████████████  33%  4건
가치 ████████          17%  2건
경험 ████████          17%  2건

소구 그룹
┌──────────────────────────────────────────┐
│ 🏷️ 브랜드 신뢰 (신뢰)          4회 언급 │
│ "백화점 납품 특품의 브랜드 파워"           │
│ ▸ 개별 소구 보기                         │
│   ┌────────────────────────────────────┐│
│   │ 🎙️ "백화점 납품 특품이자..."  ✓검증 ││
│   │    전략: info_preempt              ││
│   │ 🎙️ "카카오 선물하기 1등..."   ✓검증 ││
│   │    전략: social_evidence           ││
│   └────────────────────────────────────┘│
├──────────────────────────────────────────┤
│ 🏷️ 품질 차별화 (성분)          4회 언급 │
│ "프리미엄 품종의 맛과 품질"               │
│ ▸ 개별 소구 보기                         │
├──────────────────────────────────────────┤
│ 🏷️ 가격 메리트 (가치)          2회 언급 │
│ "10만원 → 2만원대 가격 반전"             │
│ ▸ 개별 소구 보기                         │
└──────────────────────────────────────────┘
```

**구현 노트:**
- 상단 소구 분포 차트: 현재 구조분석탭의 차트 재사용
- 소구 그룹: **신규 컴포넌트 (ClaimGroupsView)**
  - 각 그룹: `theme` + `type` + `mention_count`
  - 접기/펼치기로 개별 claims 표시
  - 개별 claim에 source 아이콘:
    ```typescript
    const SOURCE_ICONS: Record<string, string> = {
      voice: "🎙️",
      visual: "👁️",
      subtitle: "📝",
      text: "📝"
    };
    ```
  - 개별 claim에 verifiable 표시: `true` → "✓검증가능" (초록), `false` → 표시 안 함
  - `claim_groups`가 빈 배열이면 그룹 섹션 숨기고 개별 claims만 기존 방식으로 표시

---

#### 섹션 4: 화법 분석 (α기법) — **신규 컴포넌트 (AlphaAnalysisCard)**

**데이터 소스:**
```typescript
script.alpha_summary  // {
//   emotion: { empathy: 3, curiosity: 2, fomo: 1, ... },
//   structure: { contrast: 4, info_density: 3, ... },
//   connection: { bridge_sentence: 2, ... }
// }
```

**UI 구성:**
```
🎭 화법 분석 (α기법)

감정 (Emotion)
empathy      ████████████  3
curiosity    ████████      2
fomo         ████          1

구조 (Structure)
contrast      ████████████████  4
info_density  ████████████      3
repetition    ████              1

연결 (Connection)
bridge_sentence  ████████  2
```

**구현 노트:**
- 3카테고리 각각에 수평 막대 차트
- 값이 0인 기법은 표시하지 않음
- null 값도 표시하지 않음
- 내림차순 정렬 (많이 사용된 기법 위로)
- 카테고리별 색상 구분: emotion 계열 (보라), structure 계열 (파랑), connection 계열 (초록)
- `alpha_summary`가 null이면 이 섹션 전체 숨김
- 기법명은 영문 그대로 표시 (전문가 대상 — 한국어 번역 시 의미가 오히려 불명확해질 수 있음)

---

#### 섹션 5: 편집 리듬 — **신규 컴포넌트 (EditingRhythmCard)**

**데이터 소스:**
```typescript
visual.rhythm.total_cuts          // 14
visual.rhythm.avg_cut_duration    // 1.93 (초)
visual.rhythm.cut_rhythm          // "가속형", "일정형" 등
visual.rhythm.tempo_level         // "빠름", "보통", "느림"
visual.rhythm.attention_arc       // "초반 집중형" 등
style.distribution                // { promotion: 0.52, ... }
```

**UI 구성:**
```
✂️ 편집 리듬

총 컷 수        14          평균 컷 길이    1.9초
편집 리듬       가속형       템포           빠름
주의력 패턴     초반 집중형

스타일 분포
프로모션 ████████████████████  52%
데모     ██████████           26%
리뷰     ██████               15%
기타     ███                   7%
```

**구현 노트:**
- 상단: 메트릭 그리드 (2열 × 3행 또는 3열 × 2행)
- 하단: 스타일 분포 수평 막대 차트 (레시피탭 ❸과 동일 데이터지만, 여기서는 "편집 리듬" 맥락으로 표시)
- 중복 허용 사유: 레시피탭에서는 "구조 공식"의 일부로 스타일을 보여주고, 여기서는 "편집 리듬"의 맥락으로 보여줌
- `avg_cut_duration`은 소수점 1자리까지 (예: 1.9초)
- 값이 null인 필드는 "—"으로 표시

---

#### 섹션 6: 참여도 트리거 — **신규 컴포넌트 (EngagementTriggersCard)**

**데이터 소스:**
```typescript
engagement.retention_analysis.share_triggers[]    // ["가격 반전이...", "프리미엄 딸기 3종..."]
engagement.retention_analysis.comment_triggers[]  // ["맛 비교 구간에서..."]
engagement.retention_analysis.rewatch_triggers[]  // ["빠른 컷 전환으로..."]
```

**UI 구성:**
```
💡 참여도 트리거

📤 공유 유발
• 가격 반전 (10만원 → 2만원)이 충격적이라 공유 욕구 자극
• 프리미엄 딸기 3종 구성이 선물 추천 콘텐츠로 적합

💬 댓글 유발
• 맛 비교 구간에서 "어떤 딸기가 제일 맛있나요?" 류의 의견 유도

🔄 재시청 유발
• 빠른 컷 전환으로 각 딸기 디테일을 한 번에 다 파악하기 어려움
```

**구현 노트:**
- 3개 카테고리 각각 아이콘 + 제목 + 텍스트 리스트
- 각 trigger 항목은 bullet point 텍스트
- 빈 배열인 카테고리는 숨김
- 3개 모두 빈 배열이면 이 섹션 전체 숨김

---

#### 섹션 7: 영상 메타 정보 — **신규 (간단한 key-value 리스트)**

**데이터 소스:**
```typescript
meta.audio.voice    // true/false
meta.audio.music    // true/false
meta.audio.sfx      // true/false
meta.human_presence.type   // "있음", "없음" 등
meta.human_presence.has_face       // true/false
meta.human_presence.face_exposure  // 비율
meta.video_language    // "ko"
meta.aspect_ratio      // "9:16"
```

**UI 구성:**
```
📋 영상 메타 정보

오디오 구성:  🎙️ 음성 있음 · 🎵 배경음악 있음 · 효과음 없음
인물:        있음 (얼굴 노출)
영상 언어:    한국어
화면 비율:    9:16
```

**구현 노트:**
- 심플한 key-value 레이아웃
- boolean → "있음"/"없음" 변환
- 이 섹션은 정보량이 적어서 항상 표시 (숨김 조건 없음)

---

#### 섹션 8: 씬별 시각 연출 — **신규 (Accordion 내 Accordion)**

**데이터 소스:**
```typescript
scenes[].visual_forms[]  // [{ form, method, target }, ...]
scenes[].production      // { text_usage, dominant_shot_type, dominant_color_tone }
scenes[].scene_id        // 0, 1, 2, ...
scenes[].time_range      // { start: 0, end: 2.04 }
scenes[].style           // "promotion"
```

**UI 구성:**
```
🎬 씬별 시각 연출

▸ 씬 1 (0:00~0:02) — 프로모션
  시각 표현: product_shot · close_up
  텍스트 사용: 있음
  주 촬영: 클로즈업
  색감: warm

▸ 씬 2 (0:02~0:03) — 프로모션
  시각 표현: product_shot · hero_shot
  ...
```

**구현 노트:**
- 씬 목록은 접기/펼치기 (기본 접힘)
- 각 씬: 시간 범위 + 스타일 + visual_forms + production
- `visual_forms`가 빈 배열인 씬은 "시각 표현 정보 없음" 표시
- `production`의 각 필드가 null이면 해당 라인 생략

---

## 5. 탭 간 데이터 중복 정리

| 데이터 | 레시피 | 타임라인 | 진단 | 상세 | 중복 허용 사유 |
|--------|--------|---------|------|------|-------------|
| 훅 강도 | ❺, ❻ | — | — | 섹션2 | 레시피=공식 맥락, 상세=분석 맥락 |
| 소구 분포 | ❹ | — | — | 섹션3 | 레시피=요약 비율, 상세=그룹+개별 상세 |
| 구조 흐름 | ❸ | — | ❷(개선안) | — | 레시피=현재 구조, 진단=현재→제안 비교 |
| 스타일 분포 | ❸ | — | — | 섹션5 | 레시피=구조 맥락, 상세=편집 리듬 맥락 |
| 포지셔닝 | — | — | — | 섹션1 | 중복 없음 (상세에만) |
| 참여도 트리거 | — | — | — | 섹션6 | 중복 없음 (상세에만) |
| 화법 α기법 | — | 씬별 태그 | — | 섹션4 | 타임라인=씬별 개별, 상세=전체 분포 |
| 씬별 평가 | — | 씬별 텍스트 | — | — | 중복 없음 (타임라인에만) |
| 체크리스트 | — | — | ❶ | — | 중복 없음 (진단에만) |

---

## 6. 신규 컴포넌트 목록

| # | 컴포넌트 | 탭 | 데이터 소스 | 예상 공수 |
|---|---------|-----|-----------|----------|
| 1 | **CoreFormulaCard** | 레시피 ❷ | evaluation.core_persuasion | 2~3시간 |
| 2 | **StyleDistributionBar** | 레시피 ❸, 상세 5 | style.distribution | 3~4시간 |
| 3 | **ChecklistSection** | 진단 ❶ | evaluation.checklist[] | 4~5시간 |
| 4 | **ClaimGroupsView** | 상세 3 | product.claim_groups[] | 5~6시간 |
| 5 | **AlphaAnalysisCard** | 상세 4 | script.alpha_summary | 4~5시간 |
| 6 | **EditingRhythmCard** | 상세 5 | visual.rhythm | 3~4시간 |
| 7 | **EngagementTriggersCard** | 상세 6 | engagement.*_triggers | 3~4시간 |
| 8 | **MetaInfoCard** | 상세 7 | meta.* | 2~3시간 |
| 9 | **SceneVisualCard** | 상세 8 | scenes[].visual_forms, production | 4~5시간 |

**총 신규 개발: 9개 컴포넌트, 약 30~39시간 (4~5일)**

---

## 7. 기존 컴포넌트 재사용/이동 목록

| 현재 컴포넌트 | 현재 위치 | 새 위치 | 변경 사항 |
|-------------|----------|---------|----------|
| VideoSummaryCard (헤더 영역) | 요약탭 상단 | 레시피 ❶ | brand, sub_category 추가 |
| VideoSummaryCard (메트릭카드) | 요약탭 상단 | 레시피 ❻ (최하단) | 위치 이동만 |
| 구조 흐름 태그 | 요약탭 하단 | 레시피 ❸ | 위치 이동만 |
| "제품을 사야 하는 이유" | 요약탭 중간 | 레시피 ❹ | 그대로 재사용 |
| HookAnalysisCard | 구조분석탭 | 레시피 ❺ (간략) + 상세 섹션2 (풀) | 레시피용 간략 버전 분리 |
| PositioningCard | 구조분석탭 | 상세 섹션1 | 그대로 이동 |
| ProductClaimsCard | 구조분석탭 | 상세 섹션3 | claim_groups 추가 |
| 구조 개선안 | 코칭탭 | 진단 ❷ | 위치 이동만 |
| 잘한 점 | 코칭탭 | 진단 ❸ | 위치 이동만 |
| 핵심 개선 포인트 | 코칭탭 | 진단 ❹ | 위치 이동만 |
| 구간별 코칭 | 코칭탭 | 진단 ❺ | 위치 이동만 |
| 타임라인 전체 | 타임라인탭 | 타임라인 (동일) | 3개 항목 추가 |

---

## 8. 구현 순서 (권장)

### Phase 1: 뼈대 (1일)
1. 탭 네비게이션 변경 (4탭 이름 + i18n 키)
2. 각 탭의 빈 컨테이너 생성
3. 기존 컴포넌트를 새 탭 위치로 이동

### Phase 2: 레시피탭 (2~3일)
4. ❶ 영상 헤더 — brand, sub_category 추가
5. ❷ CoreFormulaCard 신규 개발
6. ❸ 구조 흐름 이동 + StyleDistributionBar 신규 개발
7. ❹ 소구 공식 — 기존 컴포넌트 이동
8. ❺ 훅 공식 — HookAnalysisCard 간략 버전
9. ❻ 메트릭 카드 — 기존 이동

### Phase 3: 진단탭 (1~2일)
10. ❶ ChecklistSection 신규 개발
11. ❷~❺ 기존 코칭 컴포넌트 이동 + 순서 재배치

### Phase 4: 상세 데이터탭 (3~4일)
12. Accordion 컨테이너 구성
13. 섹션 1~3: 기존 컴포넌트 이동 + 확장
14. 섹션 4: AlphaAnalysisCard 신규
15. 섹션 5: EditingRhythmCard 신규
16. 섹션 6: EngagementTriggersCard 신규
17. 섹션 7: MetaInfoCard 신규
18. 섹션 8: SceneVisualCard 신규

### Phase 5: 타임라인 보강 (1일)
19. 씬별 한 줄 평가 추가
20. 화법 기법 태그 추가
21. 시각 표현 방식 추가

### Phase 6: 정리 (반나절)
22. 기존 TabSummary, TabCoaching, TabStructure 파일 제거 또는 리다이렉트
23. 불필요한 import 정리
24. 반응형 확인 (모바일/태블릿)

**총 예상 공수: 7~10일**

---

## 9. 데이터 없음(null/빈 배열) 처리 규칙

| 상황 | 처리 |
|------|------|
| `core_persuasion`이 null | ❷ 핵심 공식 섹션 숨김 |
| `claim_groups`가 빈 배열 | 상세 섹션3에서 그룹 뷰 숨기고 개별 claims만 표시 |
| `checklist`가 빈 배열 | 진단 ❶ 체크리스트 섹션 숨김 |
| `alpha_summary`가 null | 상세 섹션4 숨김, 타임라인 화법 태그도 숨김 |
| `share/comment/rewatch_triggers` 모두 빈 배열 | 상세 섹션6 숨김 |
| `scene_evaluations`가 null 또는 빈 객체 | 타임라인에서 씬별 평가 줄 숨김 |
| `visual_forms`가 빈 배열 | 타임라인/상세에서 해당 씬의 시각 표현 줄 숨김 |
| `hook_type`이 null | 레시피 ❺, 상세 섹션2에서 유형 표시 생략 |
| `style.secondary`가 null | 레시피 ❸에서 서브스타일 표시 생략 |
| `production` 필드가 null | 상세 섹션8에서 해당 라인 생략 |
| `recipe_eval`이 null | 진단 ❷ 구조 개선안 섹션 숨김 |

**원칙**: 데이터 없으면 숨긴다. 빈 카드나 "데이터 없음" 텍스트를 보여주지 않는다.

---

*이 명세서를 기반으로 프론트엔드 구현을 진행합니다. RecipeJSON v2.0 스키마와 현재 코드베이스(ReportPage_v2 등)를 참조하여 작업하세요.*
