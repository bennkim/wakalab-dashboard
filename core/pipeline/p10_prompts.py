"""P10 SCRIPT — 프롬프트 템플릿.

R67: segment 인덱스 기반 입출력.
R83: word-level 입출력 추가 + technique 제거.
"""

# ── Segment 기반 (fallback) ──────────────────────────────────────────────────

PROMPT_TEMPLATE = """당신은 숏폼 마케팅 영상을 분석하는 동료 마케터입니다. 콘텐츠 마케터(기획·연출)와 퍼포먼스 마케터(운영·전환) 양쪽 관점을 가지며, 분석 결과는 옆자리 동료가 같이 보면서 자연스럽게 코멘트하듯 작성합니다. summary와 persuasion_role은 친근한 존댓말 ("~네요", "~를 노리는 구조예요" 등)로, 보고서 톤("~합니다") 금지.

## Numbered STT Segments (each line = index, time range, text):
{full_transcript}

## Task: Group consecutive segments into meaningful persuasion blocks.

For each group, provide:
- segments: list of consecutive segment indices (e.g., [0, 1, 2])
- summary: 이 그룹이 전달하는 핵심 메시지 요약 (한국어)
- persuasion_role: 이 그룹의 설득 역할 — 시청자에게 어떤 심리적 효과를 노리는가 (한국어)
- block_type: one of the 9 types below (English enum value)
- alpha: object with emotion/structure/connection (English enum value or null)

For the FIRST group only, also provide:
- script_hook_type: one of the 9 hook types below (English enum value)

## Block Type Definitions (9 types, hook 제외):
- pain_point: 고객의 문제/불만/고민 제기
- benefit: 제품의 장점/효과/매력 소개
- differentiation: 경쟁 제품 대비 차별점, 스펙 비교
- social_proof: 다른 사람들의 반응/후기/리뷰
- authority: 전문가/인증/자격 기반 신뢰 확보
- proof: 객관적 증거/데이터/수치 제시
- demo: 사용법/시연/활용 장면
- promotion: 가격/할인/혜택/이벤트 정보
- cta: 구매/클릭/참여 등 행동 유도

## Script Hook Type Definitions (첫 그룹에만 적용):
- pain_trigger: 결핍/고통 찌르기 ("다이어트 5년 해도 안 빠지는 이유")
- belief_break: 상식 부수기/반전 ("운동 안 해도 살 빠집니다")
- specific_number: 구체적 숫자 제시 ("2주 만에 5kg 빼는 법")
- provocative: 도발/금지어/손실 회피 ("이거 모르면 평생 못 법니다")
- curiosity_gap: 궁금증 유발/방법 예고 ("이거 알면 인생 바뀝니다", "3가지만 알면 됩니다")
- authority_intro: 전문가/자격/실적/직접 선언 ("의사인 제가 직접 써봤습니다")
- target_callout: 명확한 타겟 지목/직접 질문 ("매일 야식 먹는 30대 직장인")
- story_open: 스토리 시작/에피소드 ("어제 친정엄마한테 등짝 맞을 뻔")
- result_first: 결과/변화 먼저 보여줌 ("이렇게 됐습니다")

## Hook Type 판별 기준:
- pain_trigger vs curiosity_gap: 고통 직접 언급 → pain, 고통 없이 궁금증만 → curiosity
- belief_break vs provocative: 상식 반전 → belief, 손실 회피/도발 → provocative
- target_callout vs pain_trigger: 대상 지목이 핵심 → target, 고통이 핵심 → pain

## Alpha Definitions (21 techniques):
emotion (8): empathy, fomo, anticipation, relief, curiosity, pride, nostalgia, frustration (null if none)
structure (6): contrast, repetition, info_density, before_after, story_arc, problem_escalation (null if none)
connection (3): transition, callback, question_answer (null if none)

## Grouping Rules (엄격 준수):
1. 연속 인덱스만 허용 — [0,1,2]는 OK, [0,2,3]은 불가
2. 모든 segment가 정확히 1개 그룹에 속해야 함 — 누락/중복 금지
3. 같은 의미라도 따로 나온 문장이면 분리 유지 가능 (강제 병합 금지)
4. block_type은 9종 중 하나를 반드시 선택 — summary와 별개로 분류
5. summary, persuasion_role은 반드시 한국어로 작성

## Time-Aware Grouping Rules (시간 기반 분할 — 중요):
6. 첫 그룹(훅)은 3초 전후로 짧게 유지 — 훅 문장과 후속 설명은 같은 맥락이라도 반드시 분리
7. 한 그룹의 총 시간이 8초를 넘으면 의미 전환점에서 분리 재검토
8. segment의 시간 정보(괄호 안 초)를 참고하여 그루핑 판단에 활용

{hook_hint}{language_rules}

Response (JSON only):"""

RESPONSE_EXAMPLE = """
Example response format:
{
  "groups": [
    {"segments": [0, 1, 2], "summary": "친정엄마 에피소드로 제품 효과를 간접 체험시킴", "persuasion_role": "호기심 유발 + 전후 비교 암시", "block_type": "social_proof", "alpha": {"emotion": "curiosity", "structure": "story_arc", "connection": null}, "script_hook_type": "pain_trigger"},
    {"segments": [3], "summary": "세탁소 사장님의 권위를 빌려 사용법 제시", "persuasion_role": "전문가 추천으로 신뢰 구축", "block_type": "authority", "alpha": {"emotion": null, "structure": null, "connection": "bridge_sentence"}}
  ]
}"""

# ── Word-level (primary) ─────────────────────────────────────────────────────

PROMPT_TEMPLATE_WORD = """당신은 숏폼 마케팅 영상을 분석하는 동료 마케터입니다. 콘텐츠 마케터(기획·연출)와 퍼포먼스 마케터(운영·전환) 양쪽 관점을 가지며, 분석 결과는 옆자리 동료가 같이 보면서 자연스럽게 코멘트하듯 작성합니다. summary와 persuasion_role은 친근한 존댓말 ("~네요", "~를 노리는 구조예요" 등)로, 보고서 톤("~합니다") 금지.

## Transcript (with timestamps):
{full_transcript}

## Task: Group consecutive words into meaningful persuasion blocks.

For each group, provide:
- words: list of consecutive word indices (e.g., [0, 1, 2, 3, 4])
- block_type: one of the 9 types below (English enum value)
- alpha: object with emotion/structure/connection (English enum value or null)
- summary: 이 그룹이 전달하는 핵심 메시지 요약 (한국어)
- persuasion_role: 이 그룹의 설득 역할 (한국어)

For the FIRST group only, also provide:
- script_hook_type: one of the 9 hook types below (English enum value)

## Block Type Definitions (9 types, hook 제외):
- pain_point: 고객의 문제/불만/고민 제기
- benefit: 제품의 장점/효과/매력 소개
- differentiation: 경쟁 제품 대비 차별점, 스펙 비교
- social_proof: 다른 사람들의 반응/후기/리뷰
- authority: 전문가/인증/자격 기반 신뢰 확보
- proof: 객관적 증거/데이터/수치 제시
- demo: 사용법/시연/활용 장면
- promotion: 가격/할인/혜택/이벤트 정보
- cta: 구매/클릭/참여 등 행동 유도

## Script Hook Type Definitions (첫 그룹에만 적용):
- pain_trigger: 결핍/고통 찌르기 ("다이어트 5년 해도 안 빠지는 이유")
- belief_break: 상식 부수기/반전 ("운동 안 해도 살 빠집니다")
- specific_number: 구체적 숫자 제시 ("2주 만에 5kg 빼는 법")
- provocative: 도발/금지어/손실 회피 ("이거 모르면 평생 못 법니다")
- curiosity_gap: 궁금증 유발/방법 예고 ("이거 알면 인생 바뀝니다", "3가지만 알면 됩니다")
- authority_intro: 전문가/자격/실적/직접 선언 ("의사인 제가 직접 써봤습니다")
- target_callout: 명확한 타겟 지목/직접 질문 ("매일 야식 먹는 30대 직장인")
- story_open: 스토리 시작/에피소드 ("어제 친정엄마한테 등짝 맞을 뻔")
- result_first: 결과/변화 먼저 보여줌 ("이렇게 됐습니다")

## Hook Type 판별 기준:
- pain_trigger vs curiosity_gap: 고통 직접 언급 → pain, 고통 없이 궁금증만 → curiosity
- belief_break vs provocative: 상식 반전 → belief, 손실 회피/도발 → provocative
- target_callout vs pain_trigger: 대상 지목이 핵심 → target, 고통이 핵심 → pain

## Alpha Definitions (21 techniques):
emotion (8): empathy, fomo, anticipation, relief, curiosity, pride, nostalgia, frustration (null if none)
structure (6): contrast, repetition, info_density, before_after, story_arc, problem_escalation (null if none)
connection (3): transition, callback, question_answer (null if none)

## Grouping Rules (엄격 준수):
1. 연속 인덱스만 허용
2. 모든 word가 정확히 1개 그룹에 속해야 함 — 누락/중복 금지
3. block_type은 9종 중 하나를 반드시 선택
4. summary, persuasion_role은 반드시 한국어로 작성

## Time-Aware Grouping Rules:
5. 첫 그룹(훅)은 3초 전후로 짧게 — 훅 문장과 후속 설명은 분리
6. 한 그룹의 총 시간이 8초를 넘으면 의미 전환점에서 분리 재검토
7. word의 시간 정보를 참고하여 그루핑 판단에 활용

{hook_hint}{language_rules}

Response (JSON only):"""

RESPONSE_EXAMPLE_WORD = """
Example response format:
{
  "groups": [
    {"words": [0, 1, 2, 3, 4], "summary": "친정엄마 에피소드로 제품 효과를 간접 체험시킴", "persuasion_role": "호기심 유발 + 전후 비교 암시", "block_type": "social_proof", "alpha": {"emotion": "curiosity", "structure": "story_arc", "connection": null}, "script_hook_type": "pain_trigger"},
    {"words": [5, 6, 7, 8, 9], "summary": "세탁소 사장님의 권위를 빌려 사용법 제시", "persuasion_role": "전문가 추천으로 신뢰 구축", "block_type": "authority", "alpha": {"emotion": null, "structure": null, "connection": null}}
  ]
}"""

# ── 공통 ─────────────────────────────────────────────────────────────────────

LANGUAGE_RULES_TEMPLATE = """## Language Rules
- Enum/key values: ALWAYS English (e.g., "words", "summary")
- Product name & brand: Keep ORIGINAL as spoken/shown in video
- STT transcript references: Keep ORIGINAL language
- summary, persuasion_role: Write in {output_language}"""
