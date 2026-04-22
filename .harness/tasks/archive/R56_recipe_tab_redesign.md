# R56: 레시피탭 재편 — "이 영상은 어떻게 파는가?"

## 배경
현재 레시피탭은 핵심 공식/영상 구조/스타일 구성/제품을 사야 하는 이유/훅 공식/핵심 메트릭이 흩어져 있어서, 사용자가 "이 영상은 제품을 어떻게 판매하고 있는가?"에 대한 답을 직관적으로 얻지 못함.

## 목표
레시피탭을 사용자 관점에서 재편: **핵심 공식 → 훅 → 소구 전략 → 구조 → 연출 → 메트릭** 순서로.

## 개선 후 레시피탭 구조 (6섹션, 이 순서대로)

### 섹션 1: 핵심 공식 (유지)
- `evaluation.core_persuasion` 한 문장
- 현재 CoreFormulaCard 유지
- 변경 없음

### 섹션 2: 훅 공식 (유지, 일부 축소)
- `engagement.retention_analysis.hook_scan` 기반
- 3초+8초 2단 분해 유지
- **훅 강도(strong/moderate/weak) 배지 크기 축소** — 현재 너무 크게 나옴
- HookFormulaCard 또는 HookAnalysisCard 수정

### 섹션 3: 소구 포인트 (신규 — "제품을 사야 하는 이유" 대체)
- **기존 purchase_reasons 리스트 제거**
- **신규 테이블**:
```
┌─────────────────┬──────────────┬─────────────────────┐
│ 제품 특징        │ 소구 방식     │ 영상 속 표현          │
│ (claim)         │ (strategy)   │ (translation/대본)   │
├─────────────────┼──────────────┼─────────────────────┤
│ 100% NFC 착즙    │ 정보 선점     │ "설탕? 노노, 0g"     │
│ 1만원대 대용량    │ 가격 앵커링   │ "직원가보다 싸대요"    │
│ 한정 특가        │ 긴급성       │ "다신 특가 없음"      │
└─────────────────┴──────────────┴─────────────────────┘
```
- 데이터 소스: `product.claims[]` — 각 claim의 `claim` + `strategy` + `translation`
- strategy 한국어 매핑:
  - experience_shift → "경험 전환"
  - loss_aversion → "손실 회피"
  - info_preempt → "정보 선점"
  - social_evidence → "사회적 증거"
  - price_anchor → "가격 앵커링"
- strategy가 null인 claim은 소구 방식 칼럼에 "-" 또는 claim.type의 한국어명 표시
- translation이 null이면 영상 속 표현 칼럼에 claim.claim 그대로 표시
- **컴포넌트명**: `AppealPointsCard.tsx` (신규)

### 섹션 4: 영상 구조 (유지 + 라벨 개선)
- flow_order 시각화 (현재 PersuasionFlowCard)
- 블록 타입 라벨을 한국어로 통일:
  - hook → "훅: {hook_sub 한국어}" (예: "훅: 가격 충격")
  - 더이상 "첫 장면"이라고 하지 않음
  - differentiation → "차별점"
  - promotion → "할인/혜택"
  - cta → "행동 유도"
  - 등등 (BLOCK_LABELS 활용)
- flow 화살표 옆에 블록 수 표시 (예: "→ 할인/혜택(2) →")

### 섹션 5: 영상 연출 (개선)
- 현재 style_distribution을 % 숫자만 보여줌
- **개선**: 한국어 라벨 + 간단 설명 + 프로그레스 바
- 스타일 한국어 매핑:
  - demo → "시연"
  - review → "리뷰"
  - problem_solution → "문제해결"
  - before_after → "전후비교"
  - story → "스토리"
  - listicle → "리스트"
  - trend_ride → "트렌드"
  - promotion → "프로모션"
  - sensory → "감성"
  - explanation → "설명"
  - visual → "비주얼"
- 예: "프로모션 47% ████████░░ · 할인/특가 화면"
- 컴포넌트: 기존 StyleDistributionBar 수정 또는 교체

### 섹션 6: 핵심 메트릭 (유지)
- 영상 길이, 컷 수, 평균 주의도
- 변경 없음 (MetaInfoCard)

## 함께 수정할 버그/UI

### 영어 노출 수정
- 레시피탭에서 "(value)", "(trust)", "(composition)", "(function)" 등 claim.type이 영어로 노출
- ClaimTag 또는 표시하는 컴포넌트에서 한국어 매핑 적용:
  - composition → "성분/원료"
  - function → "기능/효능"
  - experience → "사용 경험"
  - trust → "신뢰/인증"
  - value → "가격/가치"
  - comparison → "비교"
  - emotion → "감성"

### 폰트 일관성
- 섹션 제목: `text-base font-semibold text-gray-900` 통일
- 본문: `text-sm text-gray-700` 통일
- 부가 정보: `text-xs text-gray-500` 통일
- 현재 섹션마다 제목 크기가 다른 것을 통일

### 플랫폼 감지 (백엔드)
- 사용자가 파일 직접 업로드 시 → platform을 "upload"로 강제
- `backend/app/routes/analyze.py`의 upload 엔드포인트에서 처리
- P02 SCAN 결과의 platform을 "upload"로 덮어쓰기

## 작업 분할 (Phase)

### P1: 소구 포인트 테이블 (프론트)
- AppealPointsCard.tsx 신규 생성
- TabRecipe.tsx에서 기존 purchase_reasons 섹션 → AppealPointsCard로 교체
- i18n 키 추가

### P2: 영어 노출 + 라벨 한국어 통일 (프론트)
- ClaimTag / recipe-utils.ts에서 claim type 한국어 매핑
- flow_order의 "첫 장면" → "훅: {hook_sub}" 변경
- BLOCK_LABELS 업데이트

### P3: 영상 연출 개선 (프론트)
- StyleDistributionBar 개선 — 한국어 라벨 + 프로그레스 바
- 스타일명 한국어 매핑 추가

### P4: 폰트 일관성 + 훅 강도 축소 (프론트)
- 섹션 제목/본문/부가 폰트 크기 통일
- 훅 강도 배지 크기 축소

### P5: 플랫폼 감지 (백엔드)
- upload 엔드포인트에서 platform="upload" 강제

## 완료 기준
- [ ] P1: 소구 포인트 테이블 표시 (claim+strategy+translation)
- [ ] P2: 영어 키 노출 0건
- [ ] P2: hook 라벨에 hook_sub 반영
- [ ] P3: 스타일 분포 한국어 + 프로그레스 바
- [ ] P4: 폰트 크기 통일
- [ ] P5: 업로드 영상 platform=upload
- [ ] 전체 npm run build 통과
- [ ] i18n ko/en/ja 추가
