# WakaLab 리포트 재설계 Plan (2026-03-28)

## 배경
- 클로드 + 주인님 + 브릿지 3자 논의 결과
- 건쌤 3초 훅 프레임워크 참고

---

## 1. 4대 분석 축

| 축 | 핵심 질문 | 현재 상태 |
|---|---|---|
| **훅** | 첫 3초에 멈추게 하는가? | ⚠️ 가장 약함 (P13 주관적 감상평) |
| **소구** | 뭘 말해서 설득하는가? | ✅ block_type 9종 enum |
| **소구연출** | 어떤 화법으로 전달하는가? | ✅ alpha 21종 enum |
| **영상연출** | 시각적으로 어떻게 보여주는가? | ✅ 씬/컷/프레임 분석 |

**원칙**: 소구/소구연출이 안정적인 이유 = enum으로 분류. 훅도 같은 패턴 적용.

---

## 2. 탭 구조 (6탭 → 3탭 + 상세)

```
Tab 1  진단              "잘 만든 거야?" (5초 답)
Tab 2  타임라인/레시피     ★ 킬러 뷰 ★
Tab 3  코칭              "어떻게 고쳐?"
(상세데이터              접힘 섹션 or 별도, B2B API 소스)
```

### Tab 1 — 진단
- 종합 판정 한 줄 + 총점(정량)
- 4축 등급표 (훅/소구/소구연출/영상연출)
- 잘 된 점 3개 / 개선 필요 3개 (데이터 근거)
- 설득 공식 한 줄 (core_persuasion)
- ⚠️ 등급은 **정량 기준** (LLM 비결정성 제거)

### Tab 2 — 타임라인/레시피 (킬러 뷰)

#### 2-Layer 에너지 그래프
```
Layer 1: Visual Energy (시각 에너지)
  - P3 edge_diff, color_diff의 2차 미분 (가속도)
  - ⚠️ abs() 제거 — 부호 유지로 오르내리는 웨이브 표현
  - smoothing: moving average 3~5프레임 (1fps 노이즈 제거)
  - abs vs 부호유지 → 실제 영상 3~4개로 비교 테스트 필요
  
Layer 2: Content Energy (콘텐츠 에너지)
  - P10 block_type + alpha + P7 claims 기반 공식
  - ⚠️ is_hook_zone 가산 제거 (순환 논리 방지)
  - 가중치: block_type_weight × 0.4 + alpha_count × 0.35 + has_claims × 0.25
  - API 호출 없음 — P12에서 룰 기반 계산
```

"visual low + content high" = 대본이 캐리하는 구간
"visual high + content low" = 연출 보강 필요

#### Hook Zone (0~3초 특별 처리)
- 에너지 그래프 위에 빨간 영역 "Hook Zone"
- 클릭 → 깊은 패널:
  - 대본 훅 유형 (script_hook_type enum)
  - 영상 훅 유형 (visual_hook_type enum)
  - 변화량 (2차 미분)
  - 체크리스트 (타겟 지목? 숫자? 금지어?)
  - 훅→본문 약속 이행 여부

#### 일반 블록 존 (3초~끝)
- 블록 바 + 씬 바 (시간축 정렬)
- 블록 클릭 → 펼침: 소구/alpha/영상연출/블록평가

### Tab 3 — 코칭
- 액션 카드 (우선순위별: 훅 > 소구 > 연출)
- 각 항목에 타임스탬프 링크 (Tab 2로 점프)
- before/after 예시
- 제작 가이드 내보내기 버튼

### 상세데이터
- Alpha 기법 분포, 소구 그룹, 씬별 연출 스타일
- B2B (아토모스 등) API 소스 역할

---

## 3. 훅 유형 enum 정의

### script_hook_type (대본 훅 유형) — 9가지
```
pain_trigger      — 결핍/고통 찌르기
belief_break      — 상식 부수기, 반전
specific_number   — 구체적 숫자 제시
provocative       — 도발/금지어/손실 회피
curiosity_gap     — 궁금증 유발 (답을 안 줌)
authority_intro   — 전문가/자격/실적 제시
target_callout    — 명확한 타겟 지목
story_open        — 스토리 시작 (에피소드)
direct_claim      — 직접적 선언/약속
```

### visual_hook_type (영상 훅 유형) — 8가지
```
face_closeup      — 인물 클로즈업 시작
text_first        — 텍스트 자막 먼저
product_reveal    — 제품 바로 등장
action_start      — 움직임/동작으로 시작
before_after      — 전후 비교 스플릿
scene_change      — 빠른 씬 전환
static_talk       — 정적 화면 + 말하기
pattern_break     — 예상 깨는 시각 요소
```

### 건쌤 기반 체크리스트 (정량)
```
[ ] 타겟 지목 — 첫 블록에 특정 대상 언급
[ ] 결핍/손실 회피 — 부정어/금지어 패턴
[ ] 숫자 포함 — 첫 블록에 구체적 숫자
[ ] 0.5초 빈 화면 없음 — P3 첫 프레임 즉시 시작
[ ] 시청각 타격감 — 첫 3초 edge_diff 기준 이상
[ ] 훅→본문 일관성 — 첫 블록 vs 나머지 의미 연결
```

---

## 4. 파이프라인 변경 사항

### 변경 없음 (기존 유지)
- P1 STT, P2 SCAN, P3 EXTRACT, P4 CLASSIFY
- P7 PRODUCT

### P10 SCRIPT — 프롬프트 수정만
- 첫 블록에 `script_hook_type` enum 추가
- 기존 block_type + alpha는 유지

### P12 BUILD — 로직 추가 (API 호출 없음)
- Visual Energy 계산: P3 edge_diff/color_diff → 2차 미분
- Content Energy 계산: block_type + alpha + claims → 공식
- Hook 분석 조합: P10 첫 블록 + P4 첫 3초 → hook_analysis 정량 생성
- 4축 등급 계산 (정량 기준)

### P13 EVALUATE — 역할 축소
- 정량 진단은 P12에서 처리
- P13은 **코칭/개선안/포지셔닝**만 담당
- hook_strength 같은 감상평 삭제 → P12 정량으로 대체

### Gemini 추가 호출: 0건

---

## 5. 구현 순서

```
Phase A: 백엔드 (P10+P12+P13 수정)
  A1. 훅 유형 enum 정의 (schemas/)
  A2. P10 프롬프트에 script_hook_type 추가
  A3. P12에 Visual/Content Energy 계산 추가
  A4. P12에 Hook 분석 + 4축 등급 정량 계산
  A5. P13 역할 축소 (코칭만)
  A6. RecipeJSON 스키마 확장

Phase B: 프론트엔드 (탭 재설계)
  B1. 6탭 → 3탭 + 상세 구조 변경
  B2. 2-Layer 에너지 그래프 컴포넌트
  B3. Hook Zone 특별 패널
  B4. 블록 × 에너지 매핑 뷰
  B5. 4축 등급표 (진단 탭)
  B6. 코칭 탭 액션 카드

Phase C: 정량 기준 튜닝
  C1. 실제 영상으로 4축 등급 기준 조정
  C2. Content Energy 공식 가중치 튜닝
  C3. Hook 체크리스트 기준값 조정
```

---

## 6. 참고 자료
- 건쌤(@gun_ssam01) 3초 훅 공식 — file_553
- 클로드 분석 의견 — file_619, file_620
- Sandcastle.ai 경쟁 분석 — research/competitors/

---

*작성: 브릿지 | 2026-03-28 23:20 KST*
