# R72: block_type(9종) + alpha(21종) 복원 + 프론트 표시

## 목적
R67에서 삭제한 블록 타입 분류(9종)와 화법 태깅(21종)을 복원한다.
segment 그룹핑 + 내용분석(summary/persuasion_role/technique)은 유지하면서,
각 블록에 block_type과 alpha를 추가로 태깅한다.

## 설계

### P10 프롬프트에 추가

현재 출력:
```json
{"groups": [{"segments": [0,1,2], "summary": "...", "persuasion_role": "...", "technique": "..."}]}
```

변경 출력:
```json
{"groups": [{
  "segments": [0,1,2],
  "summary": "...",
  "persuasion_role": "...",
  "technique": "...",
  "block_type": "benefit",
  "alpha": {"emotion": "curiosity", "structure": "story_arc", "connection": null}
}]}
```

### block_type 9종 (hook 제외)
pain_point, benefit, differentiation, social_proof, authority, proof, demo, promotion, cta

### alpha 21종
- emotion 8종: empathy, fomo, anticipation, relief, curiosity, pride, nostalgia, frustration
- structure 8종: reversal, contrast, repetition, info_density, escalation, before_after, problem_solution, story_arc
- connection 5종: bridge_sentence, rhythm_shift, callback, question_answer, pause_emphasis

### flow_order + alpha_summary 복원
- flow_order: 블록별 block_type 배열
- alpha_summary: 전체 alpha 빈도 집계

## 산출물

### 1. P10 프롬프트 (p10_prompts.py)
- block_type 9종 정의 + 판단 기준 추가
- alpha 21종 정의 추가
- 출력 포맷에 block_type + alpha 추가

### 2. P10 코드 (p10_script.py)
- _groups_to_blocks에서 block_type, alpha 매핑
- flow_order 생성 (블록별 block_type 배열)
- alpha_summary 생성 (전체 빈도 집계)

### 3. 스키마 (pipeline.py, recipe.py)
- ScriptBlock에 block_type, alpha 필드 복원
- ScriptOutput에 flow_order, alpha_summary 복원
- RecipeBlock에 block_type, alpha 복원
- RecipeScript에 flow_order, alpha_summary 복원

### 4. P12 (p12_build.py)
- flow_order, alpha_summary를 RecipeScript에 포함

### 5. 프론트엔드
- BlockCards: block_type 뱃지 + alpha 표시 + summary 표시
- UnifiedTimeline: block_type 기반 컬러바 복원
- 구조흐름(flow_order) 시각화 복원
- 화법(alpha_summary) 요약 표시 복원

## 수용 기준
- [ ] Python 전체 컴파일 통과
- [ ] npm run build 통과
- [ ] 로컬 테스트: 블록에 block_type + alpha 포함
- [ ] flow_order, alpha_summary 생성 확인
- [ ] 프론트에서 구조흐름 + 화법 표시
