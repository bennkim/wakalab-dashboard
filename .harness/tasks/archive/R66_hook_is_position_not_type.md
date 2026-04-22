# R66: hook은 위치(구간)이지 블록 타입이 아니다

## 목적
hook을 블록 타입(설득 의도)에서 제거하고, 훅 구간(첫 N초)에 어떤 설득 블록이 위치하는지로 분석 구조를 변경한다.

현재: "이 문장은 hook 타입이다" (잘못됨 — hook은 의도가 아님)
변경: "첫 3초 구간(훅)에 benefit(story_arc)이 위치한다" (맞음)

## 설계

### 블록 타입 변경
```
현재 11종: hook, pain_point, benefit, differentiation, social_proof,
           authority, proof, demo, promotion, cta, other

변경 10종: pain_point, benefit, differentiation, social_proof,
           authority, proof, demo, promotion, cta, other
           (hook 제거)
```

### flow_order 변경
```
현재: ["hook", "benefit", "demo", "pain_point", "social_proof", "cta"]
변경: ["benefit", "demo", "pain_point", "social_proof", "cta"]
```

### 훅 분석은 별도 (P9 ENGAGE가 이미 담당)
- P9에서 hook_strength, hook_reason, hook_scan 이미 분석 중
- P10에서는 순수 설득 블록만 분류
- 훅 구간 = 첫 블록(또는 첫 3초에 걸치는 블록들)
- 훅 내용 = 그 블록의 type + alpha → "benefit으로 시작하며 curiosity 화법"

## 산출물

### 1. `core/schemas/enums.py` 수정
- BlockType에서 HOOK 제거

### 2. `core/pipeline/p10_prompts.py` 수정
- hook 블록 정의 전체 제거
- hook_sub 관련 설명 제거
- 블록 분리 규칙에서 hook 관련 규칙 수정:
  - "hook은 항상 독립 블록이며, 영상 시작부터 첫 3초 이내" → 제거
  - "첫 3초의 FOMO/호기심 유발은 pain_point가 아니라 hook이다" → 제거
  - "hook 직후 FOMO/호기심 문장 → hook 연장" → 제거
- 대신 추가: "첫 블록은 영상의 훅 역할을 하지만, 블록 타입은 설득 의도로 분류하라. 예: 첫 3초에 호기심 유발 → benefit 또는 pain_point (내용에 따라)"
- Response example에서 hook 제거, flow_order에서 hook 제거
- hook_sub 필드 제거 (프롬프트 내)

### 3. `core/pipeline/p10_script.py` 수정
- `_VALID_BLOCK_TYPES`에서 "hook" 제거
- `_VALID_HOOK_SUBS` 삭제 (더 이상 불필요)
- `_EXEMPT_SHORT_TYPES`에서 "hook" 제거 (cta만 남음)
- `_normalize_response()`에서 hook_sub 관련 로직 제거
- hook을 반환하면 → benefit 또는 pain_point로 재분류 (폴백)

### 4. `core/schemas/pipeline.py` 수정
- ScriptBlock에서 hook_sub 필드 제거

### 5. `core/pipeline/p13_evaluate.py` 수정
- hook 관련 checklist/평가에서 블록 타입 "hook" 참조 제거
- 훅 분석은 P9 데이터(hook_strength, hook_scan) 기반으로 유지
- "first_type == hook" 로직 → 첫 블록 타입 참조로 변경

### 6. `core/pipeline/p12_build.py` 수정
- 블록 타입 한글/영어/일본어 매핑에서 hook 제거

### 7. `frontend/src/components/Report/BlockCards.tsx` 수정
- hook 색상/라벨 제거 (또는 legacy 호환으로 유지)
- hook_sub 표시 로직 제거

## 수용 기준 (Acceptance Criteria)

### 자동 검증 가능 (check-acceptance.sh)
- [ ] `python -m py_compile core/pipeline/p10_script.py` 통과
- [ ] `python -m py_compile core/pipeline/p10_prompts.py` 통과
- [ ] `python -m py_compile core/pipeline/p13_evaluate.py` 통과
- [ ] `python -m py_compile core/pipeline/p12_build.py` 통과
- [ ] `python -m py_compile core/schemas/enums.py` 통과
- [ ] `python -m py_compile core/schemas/pipeline.py` 통과
- [ ] `npm run build` 통과
- [ ] `grep "HOOK" core/schemas/enums.py` — HOOK 없음
- [ ] `grep "\"hook\"" core/pipeline/p10_prompts.py` — 블록 타입으로서 hook 없음 (설명 문맥 제외)

### AI 리뷰 검증 (ai-review.sh)
- [ ] P10 프롬프트에 hook 블록 타입 정의가 없음
- [ ] Gemini가 hook을 반환하면 재분류하는 폴백 존재
- [ ] P13 평가에서 훅 분석이 P9 데이터 기반으로 유지됨
- [ ] 프론트에서 기존 hook 데이터(legacy) 표시 시 크래시 없음 (하위 호환)
- [ ] flow_order에 hook이 포함되지 않음

### 파괴 테스트 (ai-break.sh)
- [ ] 기존 분석 결과(hook 포함)를 리포트에서 표시할 때 크래시 없음
- [ ] Gemini가 여전히 hook을 반환하는 경우 graceful 처리

## 파일 목록

| 파일 | 신규/수정 | 설명 |
|------|----------|------|
| `core/schemas/enums.py` | 수정 | BlockType에서 HOOK 제거 |
| `core/schemas/pipeline.py` | 수정 | ScriptBlock에서 hook_sub 제거 |
| `core/pipeline/p10_prompts.py` | 수정 | hook 블록 정의/규칙 제거 |
| `core/pipeline/p10_script.py` | 수정 | hook 관련 validation 로직 제거, 폴백 추가 |
| `core/pipeline/p12_build.py` | 수정 | hook 매핑 제거 |
| `core/pipeline/p13_evaluate.py` | 수정 | hook 블록 참조 → 첫 블록 참조로 변경 |
| `frontend/src/components/Report/BlockCards.tsx` | 수정 | hook 색상/hook_sub 로직 제거 (legacy 호환 유지) |

## 비고
- **하위 호환 중요**: 기존 208건의 recipe_json에 hook 블록이 있으므로, 프론트에서 hook을 만나도 크래시하면 안 됨. BlockCards에서 hook 색상은 유지하되 "더 이상 생성 안 됨" 상태로.
- P9(ENGAGE)의 hook_strength, hook_reason, hook_scan은 그대로 유지 — 영상의 훅 구간 분석은 P9 역할
- P10은 순수 "설득 의도" 분류만 담당
- HookAnalysisCard, HookFormulaCard 컴포넌트는 P9 데이터 기반이므로 변경 불필요
