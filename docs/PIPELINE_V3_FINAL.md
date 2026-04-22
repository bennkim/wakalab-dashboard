# WakaLab Pipeline V3 최종 (2026-03-29 01:30)

## 파이프라인 구조

```
병렬①: P1(STT) + P2(SCAN) + P3(EXTRACT)
병렬②: P4(CLASSIFY) + P_HOOK(훅 판단)      ← P1+P3 후
순차:   P10(SCRIPT) ← P_HOOK.hook_end_sec   ← P1 + P_HOOK 후
병렬③: P7(PRODUCT) + P_SCENE(씬 해석)      ← P10+P4 후
순차:   P12(BUILD) → P13(EVALUATE)
```

## 설계 원칙
1. **한 Phase = 한 가지만 잘 하기** (할루시네이션 방지)
2. **분류는 enum, 해석은 LLM, 조합은 코드** (역할 분리)
3. **수집은 지금, 계산은 나중** (quality_score)
4. **프론트에서 쓰는 것은 빼지 않기** (summary, block_evaluations 유지)

## Phase별 상세

### P1 STT (Soniox, 1회)
- 입력: 영상 오디오
- 출력: word-level timestamps + segments
- 변경: word-level 보존 → P10에 전달

### P2 SCAN (Flash-Lite, 1회)
- 입력: 영상 전체
- 출력: 제품/메타/오디오
- 변경: ProductCategory enum 추가

### P3 EXTRACT (로컬, 0회)
- 입력: 영상
- 출력: frames, edge_diff, color_diff, scene_boundaries, attention_curve

### P_HOOK (Flash, 1회 — 신규)
- 입력: P1 첫 10초 + P3 에너지 첫 10초 + P4 첫 10초
- 출력: hook_end_sec, script_hook_type, visual_hook_type, hook_summary, hook_promise, weakness
- 의존: P1 + P3 (+ P4 있으면 활용, 없으면 P3만으로)

### P4 CLASSIFY (Flash-Lite, N회)
- 입력: P3 frames
- 출력: shot_type, has_product, has_person, description, text_content, text_position
- 변경: R82 완료 ✅

### P10 SCRIPT (Flash, 1회)
- 입력: P1 words + P_HOOK.hook_end_sec
- 출력: segments, block_type, alpha(3), script_hook_type, summary, persuasion_role
- 변경: word-level 입력 + technique 삭제 + hook_end_sec 힌트

### P7 PRODUCT (Flash, 1회)
- 입력: P10 블록 + P2 + 영상
- 출력: visual_emphasis, script_visual_relation, claims
- 변경: claims에 level + appeal_direction 추가
- claim 필드: { text, type, level, appeal_direction, layer, verifiable }

### P_SCENE (Flash, 1회 — 신규)
- 입력: P4 descriptions 씬 단위 집계 + P10 블록 + P2 맥락
- 출력: 씬별 style, role, description, transition_intent

### P12 BUILD (로컬, 0회)
- 입력: 전체 Phase 결과
- 출력: RecipeJSON
- 변경: position_slot, hook_zone, 정량 risk_zones, 조회수 저장, 온톨로지 필드 매핑

### P13 EVALUATE (Flash, 1회)
- 입력: RecipeJSON (요약)
- 출력: summary, strengths, improvements, positioning, block_evaluations, core_persuasion
- 변경: 10섹션 → 6섹션 (hook/scene/risk/triggers 이관/삭제)

## 온톨로지 연동

### Tier 1 (지금)
- ProductCategory enum (P2)
- ClaimLevel + AppealDirection enum (P7)
- position_slot + hook_zone (P12)
- ScriptHookType + VisualHookType (P_HOOK + P10)
- DB 컬럼: ✅ 모두 추가 완료

### Tier 2 (지금 수집, 나중 계산)
- views: URL 분석 시 수집 → analysis_summary.views
- quality_score: 100+ 영상 후 계산

### Tier 3 (500+ 영상 후)
- 목적별 embedding 분리
- structure / style / claim embedding

## 비용
- Flash-Lite: 2회 + N회(P4)
- Flash: 5회 (P_HOOK, P10, P7, P_SCENE, P13)
- 건당: ~$0.058

## 구현 순서
```
R82: P4 재설계 ✅ 완료
R83: P1 word 보존 + P10 word-level + technique 삭제
R84: P_HOOK 신규 + P10 hook_end_sec 연동
R85: P_SCENE 신규
R86: P7 확장 (ClaimLevel + AppealDirection) + P2 ProductCategory
R87: P12 통합 (position_slot + hook_zone + risk_zones + 조회수 저장)
R88: P13 축소 (6섹션) + 정규화 테이블 저장 확인
R89: 프론트 (R81-B~D)
```

---
*확정: 주인님 + 브릿지 | 2026-03-29 01:30 KST*
