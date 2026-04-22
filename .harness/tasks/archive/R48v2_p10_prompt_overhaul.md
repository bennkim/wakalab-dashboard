# R48v2: P10 프롬프트 전면 교체

> 상태: 승인됨
> 원본 명세서: `/Users/tymini/.openclaw/media/inbound/WAKALAB_P10_IMPROVEMENT_SPEC_1---4b3323db-ec8d-496f-97b3-8ae91b1ee834.md` (섹션 3.1)
> 대상 파일: `core/pipeline/p10_script.py`
> 영향: P10 프롬프트만 교체. 후처리 코드/스키마/프론트 변경 없음.

---

## 0. 목적

현재 Block types는 한 줄 설명만 있어서 경계선 케이스에서 Gemini가 자의적 판단.
명세서 v2의 상세 프롬프트(각 블록마다 sub/예시/주의사항 + 알파 상세 설명)로 전면 교체하여 분류 정확도를 높인다.

## 1. 변경 내용

`PROMPT_TEMPLATE`의 `## Task: Break script into persuasion blocks.` 이후부터 `## Output Rules:` 끝까지를 **통째로 교체**.

### 1.1 교체할 범위 (현재 코드 기준)

시작: `## Task: Break script into persuasion blocks.` (약 라인 42)
끝: `- 블록 수가 목표 범위를 벗어나면 재검토하라` (약 라인 225)

### 1.2 교체할 내용

아래 내용으로 교체:

```
## Task: Break script into persuasion blocks.

Block types (뼈대 11종) — 각 블록의 정의, sub 타입, 예시, 주의사항:

- hook: 첫 3초 시청자 주의 포착
  sub: curiosity(호기심)/price(가격충격)/fomo(놓칠까봐)/question(질문)/shock(충격)/empathy(공감)/trend(트렌드)
  예: "잠깐만요!", "이거 모르면 후회해요", "이 가격 실화?"
  주의: 첫 3초 이내의 FOMO/호기심 유발은 pain_point가 아니라 hook이다

- pain_point: 고객의 고민/불편/문제 제기 (hook 이후에 등장)
  예: "피부 트러블 때문에 고민이시죠?", "매일 건강 걱정되시죠?"
  주의: 첫 3초의 FOMO/호기심 유발은 pain_point가 아니라 hook이다
  주의: "이거 모르면 후회해요"는 hook(sub:fomo 또는 curiosity)이지 pain_point가 아니다

- differentiation: 경쟁 대비 "다른 점" 강조 — 제품 스펙/성분/원료 나열 포함
  예: "100% NFC 착즙", "물 한 방울 안 섞은", "당근 16.7개 통째로", "설탕 없고 첨가물 없고"
  주의: 제품 성분/스펙/원료를 나열하는 구간은 절대 other가 아니다 → differentiation
  주의: 제품 스펙 나열은 benefit이 아니라 differentiation이다

- benefit: 핵심 베네핏 — 제품 사용의 효과/결과
  sub: sensory(감각적)/functional(기능적)/emotional(감정적)/process(과정)
  예: "피부가 달라져요", "아침이 상쾌해요", "마시면 컨디션이 좋아져요"
  주의: 제품 스펙 나열(성분, 함량, 인증)은 benefit이 아니라 differentiation이다
  주의: 타인의 후기 인용은 benefit이 아니라 social_proof이다

- social_proof: 타인/다수의 반응/후기/선택 인용
  예: "후기가 쏟아지고 있어요", "100만 개 팔렸어요", "누적 판매 1위"
  주의: 화자 본인의 경험은 social_proof가 아니라 benefit이다

- authority: 전문가/기관/인증 1곳의 권위 부여
  예: "피부과 전문의 추천", "식약처 인증"
  주의: 다수의 선택/반응은 authority가 아니라 social_proof이다

- proof: 주장 뒷받침하는 객관적 증거/데이터/실험
  예: "임상시험 결과", "성분 분석표", "3주 만에 효과 입증"
  주의: 제품 스펙(함량, 성분)은 proof가 아니라 differentiation이다

- demo: 사용법/시연
  예: "이렇게 바르시면 됩니다", "하루 한 번 아침저녁으로"

- promotion: 가격/할인/한정/증정/특가
  예: "8천 원대", "3병에 레몬 스틱 증정", "한정 수량 시크릿 특가"
  주의: 가격과 효과가 함께 언급되면 가격이 주이면 promotion이다

- cta: "지금 바로", "링크 클릭" 등 즉각적 행동 지시
  예: "밑에 링크 누르세요", "지금 바로 구매하세요"

- other: 최후의 수단 — 위 10개 중 어디에도 해당하지 않을 때만 사용
  other_reason 필수.
  주의: 제품 관련 내용(스펙/성분/가격/효과/후기)이면 other가 아닐 가능성이 매우 높다.
  주의: 제품 성분/스펙 나열 → differentiation. 사용법 → demo. 브랜드 소개 → authority.
  판단이 모호하면 other 대신 가장 가까운 블록 타입을 선택하라.


Alpha techniques (화법) — for EACH block:

블록 = "무슨 말을 하는가" (설득 의도)
알파 = "어떻게 말하는가" (화법/기법)
같은 블록이라도 알파가 다를 수 있고, 같은 알파라도 블록이 다를 수 있다.

예:
- [promotion] + [fomo] + [info_density] + [bridge_sentence]
  → "근데요, 이게 만 원도 안 해요, 8천 원대! 한정 수량이에요!"
- [hook] + [curiosity] = "이거 모르면 후회해요" (시선 포착 목적)
- [benefit] + [curiosity] = "근데 이게 진짜 대박인 이유는..." (장점 소개 목적)

emotion (감정 유발) — 8종:
  empathy(공감): "다들 그렇잖아요"
  fomo(놓칠까봐 두려움): "한정 수량!", "지금 아니면 없어요"
  anticipation(기대감): "이게 진짜 대박인 이유는..."
  relief(안도/해소): "이제 걱정 없어요"
  curiosity(호기심): "이거 모르면 후회해요"
  pride(자부심/뿌듯함): "당신만 알고 있는"
  nostalgia(향수/추억): "어렸을 때 먹던 그 맛"
  frustration(짜증/답답함): "아직도 이거 쓰세요?"
  null: 해당 없음

structure (구조 기법) — 8종:
  reversal(반전): "근데 사실은..."
  contrast(대비): "전 vs 후", "A는 X인데 B는 Y"
  repetition(반복 강조): "잠깐, 잠깐, 잠깐만요!"
  info_density(정보 밀도): 짧은 시간에 스펙/수치 나열
  escalation(점층법): 점점 강해지는 메시지
  before_after(전후 비교): "쓰기 전 → 쓴 후"
  problem_solution(문제→해결): "고민이죠? → 이걸 쓰세요"
  story_arc(서사 구조): 미니 스토리텔링
  null: 해당 없음

connection (연결 기법) — 5종:
  bridge_sentence(연결 문장): "근데요,", "그런데 말이죠"
  rhythm_shift(리듬 전환): 갑자기 빠르게/느리게
  callback(앞 내용 재언급): "아까 말한 그 가격이요"
  question_answer(질문→답변): "왜 이게 좋냐면요?"
  pause_emphasis(일시정지 강조): "잠깐..." (멈춤 후 핵심)
  null: 해당 없음

alpha_summary: 영상 전체에서 각 기법이 몇 번 등장했는지 카운트 → 영상의 "화법 DNA"


## Block Segmentation Rules (블록 분리 규칙):

### 원칙: 블록 경계는 "설득 의도가 바뀌는 지점"에서만 나눈다.

1. 같은 설득 의도(block type)가 연속되면 반드시 하나의 블록으로 합친다.
   - ❌ differentiation → differentiation → differentiation (3개로 분리)
   - ✅ differentiation (1개로 합침, text에 전체 내용 포함)

2. 하나의 블록 안에 여러 문장이 포함될 수 있다.

3. 같은 block_type이 비연속으로 등장하는 것은 허용한다.
   - benefit → proof → benefit = 3블록 (OK)

4. hook은 항상 독립 블록이며, 영상 시작부터 첫 3초 이내로 한정한다.

5. cta는 항상 독립 블록이며, 영상 마지막의 행동 유도 구간이다.

6. 목표 블록 수 가이드:
   - 15~30초 영상: 4~7블록
   - 30~60초 영상: 6~10블록


## Block Classification Decision Rules (블록 타입 판단 기준):

### 원칙: "이 문장(구간)의 1차 설득 목적이 무엇인가?"를 기준으로 판단한다.

### 1. promotion vs benefit
가격/할인/한정수량/쿠폰/증정/특가 → promotion
제품 효과/결과/장점 → benefit
가격+효과 함께 → 가격이 주면 promotion

### 2. differentiation vs benefit
경쟁 대비 "다른 점" → differentiation
사용 효과/결과 → benefit
"vs 무엇?" 암시 → differentiation

### 3. social_proof vs benefit
본인 경험 → benefit
타인/다수 반응/후기 인용 → social_proof

### 4. authority vs social_proof
전문가/기관 1곳 → authority
다수의 선택/반응 → social_proof

### 5. promotion vs cta
혜택 정보 전달 → promotion
행동 지시 → cta
마지막 문장이면 → cta

### 6. pain_point vs hook
첫 3초 → hook (위치 우선)
3초 이후 고민/문제 제기 → pain_point

### 7. differentiation vs proof
스펙/성분 설명 → differentiation
객관적 증거/실험 → proof

### 8. demo vs benefit
방법/과정 → demo
효과/결과 → benefit

### 9. demo vs proof
사용법 시연 → demo
주장 입증 → proof

### 10. hook vs promotion
첫 3초 → hook (위치 우선)
3초 이후 가격/혜택 → promotion

### 11. other 최소화 규칙
제품 관련 → other 아님. 제품 스펙 → differentiation. 사용법 → demo. 브랜드 → authority. 가격 → promotion. 후기 → social_proof.
other 허용: 인사/잡담/음악만 있는 구간.

### 12. hook과 직후 문장의 관계
hook 직후(3초~5초 부근) FOMO/호기심 문장 → hook 연장 (pain_point 아님).
- ❌ "이거 모르면 후회해요" → pain_point
- ✅ "이거 모르면 후회해요" → hook 연장
진짜 pain_point: "매일 아침 피부 트러블 때문에 고민이시죠?" (구체적 고민)


## Output Rules:
- block alpha = representative technique for the block
- alpha_summary = count ALL technique instances across ALL utterances in the video
- product_claim_ref = exact claim text from claims list, null if not linked
- 위 블록 분리 규칙과 판단 기준을 반드시 따르라
- 블록 수가 목표 범위를 벗어나면 재검토하라
```

## 2. 완료 기준

- [ ] PROMPT_TEMPLATE의 `## Task:` ~ `## Output Rules:` 끝까지 통째로 교체
- [ ] Block types: 11개 각각에 sub/예시/주의사항 포함
- [ ] Alpha techniques: 한국어명 + 설명 + 예시 + 블록-알파 관계 설명
- [ ] Classification Rules: 10쌍 → 12개 (other 최소화 + hook 연장 추가)
- [ ] RESPONSE_EXAMPLE은 변경하지 말 것
- [ ] 후처리 코드(merge_consecutive_blocks, _reclassify_other 등) 변경하지 말 것
- [ ] `python3 -c "import ast; ast.parse(open('core/pipeline/p10_script.py').read()); print('OK')"` 통과

## 3. 하지 말 것

- ❌ RESPONSE_EXAMPLE 변경
- ❌ 후처리 함수 변경 (merge_consecutive_blocks, _reclassify_other, _normalize_response)
- ❌ ScriptOutput 스키마 변경
- ❌ 다른 파이프라인 파일 수정
- ❌ 프론트엔드 파일 수정
