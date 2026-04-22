# R53: 파이프라인 프롬프트 통합 업그레이드

> 상태: 승인됨
> 기반: WAKALAB_PROMPT_REVIEW 명세서 + 브릿지 추가 분석

---

## 1. P07 PRODUCT (`core/pipeline/p07_product.py`)

### 1-1. 소구 타입 5종 → 7종 + 세부 18종

현재 PROMPT_TEMPLATE의 "Classify each by consumer question:" 섹션을 아래로 교체:

```
Classify each claim with type (상위 7종) and sub_type (세부):

- composition: "뭐가 들었어?" — 스펙, 성분, 소재, 원산지
  sub_type: ingredient(원재료/성분), origin(원산지/산지), spec_data(스펙/수치/용량)
  예: "100% NFC 착즙" → composition / ingredient
  예: "국내산 흑염소" → composition / origin
  예: "2kg 대용량" → composition / spec_data

- function: "뭘 해주는데?" — 기능, 효능, 편의성, 제조 방식
  sub_type: feature_demo(기능시연/효능), manufacturing(제조공정/제조방식)
  예: "48시간 저온 숙성" → function / manufacturing
  예: "하루 한 팩이면 끝" → function / feature_demo

- experience: "써보면 어때?" — 감각, 사용감, 라이프스타일
  sub_type: lifestyle(라이프스타일/일상), design_aesthetic(디자인/심미), nostalgia(향수/추억)
  예: "써보니까 피부가 달라져요" → experience / lifestyle
  예: "이 쫀득한 식감" → experience / lifestyle
  예: "어릴 때 먹던 그 맛" → experience / nostalgia

- trust: "믿을 수 있어?" — 인증, 수상, 보증, 후기, 진정성
  sub_type: authority(전문가/권위), guarantee(보장/인증), track_record(실적/수상), social_proof(후기/반응), authenticity(리얼/진정성)
  예: "피부과 전문의 추천" → trust / authority
  예: "누적 판매 200만 개" → trust / track_record
  예: "카카오톡 선물하기 1위" → trust / social_proof
  예: "직접 써본 솔직 후기" → trust / authenticity
  예: "100% 환불 보장" → trust / guarantee

- value: "얼마야?" — 가격, 할인, 혜택, 긴급성
  sub_type: price(가격혜택/할인), urgency(긴급한정/수량제한)
  예: "지금 60% 할인" → value / price
  예: "한정 수량 100개" → value / urgency

- comparison: "뭐가 다른데?" — 경쟁 대비 차별점, 통념 반박
  sub_type: comparison(비교우위/차별), myth_bust(오해반박/통념깨기)
  예: "다른 제품은 물 섞지만 우리는 100% 원액" → comparison / comparison
  예: "흑염소 = 노린내? 이건 다릅니다" → comparison / myth_bust

- emotion: "어떤 느낌이야?" — 감성, 분위기, 정서적 가치
  sub_type: emotional(감정호소/감성)
  예: "부모님께 건강 선물" → emotion / emotional
  예: "소중한 사람에게" → emotion / emotional
```

### 1-2. 전략 태그 5종 추가

현재 프롬프트의 "Tag objectivity layer:" 아래에 추가:

```
Tag persuasion strategy (how the claim is delivered):
- experience_shift: 스펙을 일상 경험으로 전환 ("세라마이드 3종" → "세수 후 촉촉함")
- loss_aversion: 안 사면 손해 프레이밍 ("이거 안 쓰면 피부 건조해질 수 있어요")
- info_preempt: 정보 선점으로 신뢰 구축 ("성분표 직접 보여드릴게요")
- social_evidence: 타인 반응/후기 활용 ("댓글에 다들 재구매한다고...")
- price_anchor: 가격 비교/앵커링 ("백화점 제품 반값")
- null: 명확한 전략이 없으면 null
```

### 1-3. Response JSON 구조 업데이트

현재 `Response (JSON only):` 뒤에 JSON 예시가 없음. 추가:

```json
[
  {
    "type": "composition",
    "sub_type": "ingredient",
    "claim": "100% NFC 착즙 당근",
    "evidence": "영상에서 '물 한 방울 안 섞은' 텍스트 표시",
    "objectivity": "fact",
    "strategy": "info_preempt"
  }
]
```

---

## 2. P7.5 CLAIM GROUPING (`core/pipeline/p7_5_claim_grouping.py`)

### 2-1. 예시의 "price" → "value" 수정

59행 근처: `"type": "price"` → `"type": "value"`

### 2-2. 타입 규칙 추가

프롬프트 내 규칙 추가:
```
Rules:
- type must be one of the 7 appeal types from P07: composition / function / experience / trust / value / comparison / emotion
- Do NOT use other type names (e.g., "price" → use "value")
- sub_type: use the representative sub_type from the dominant claim in the group
```

---

## 3. P08 VISUAL (`core/pipeline/p08_visual.py`)

### 3-1. style 9종 → 11종

현재 49~61행 근처의 style 목록:
```
1. style: demo / review / problem_solution / before_after / story / listicle / trend_ride / promotion / sensory
```

변경:
```
1. style: demo / review / problem_solution / before_after / story / listicle / trend_ride / promotion / sensory / explanation / visual
   - explanation: 정보 전달 중심 (성분 설명, 사용법 안내, 비교 차트)
   - visual: 감각적 비주얼 중심 (제품 클로즈업, 분위기 영상, 무대사 비주얼)
```

---

## 4. P09 ENGAGE (`core/pipeline/p09_engage.py`)

### 4-1. hook_type 비정형 → 9종 확정

현재 47행:
```
- hook_type: hooking strategy type (question/shock/curiosity/benefit/story/etc.)
```

변경:
```
- hook_type: hooking strategy type. Must be one of:
  - curiosity: 호기심 유발 ("이거 모르면 후회해요")
  - price: 가격 충격 ("이 가격 실화?")
  - fomo: 놓칠까봐 ("한정 수량!", "지금 아니면 없어요")
  - question: 질문 던지기 ("피부 고민 있으시죠?")
  - shock: 충격/놀라움 ("모르면 무섭방!")
  - empathy: 공감 유발 ("다들 이런 경험 있잖아요")
  - trend: 트렌드 활용 ("요즘 난리 난 그 제품")
  - benefit: 이점 직접 제시 ("이거 하나면 끝")
  - story: 스토리 시작 ("제가 3년 전에...")
```

### 4-2. appeal_type → P07 7종 통일

현재 43행:
```
- appeal_type: appeal type shown (price/experience/information/emotion/null)
```

변경:
```
- appeal_type: appeal type shown. Must be one of:
  composition / function / experience / trust / value / comparison / emotion / null
```

### 4-3. hook_scan JSON 응답 예시 추가

프롬프트 끝 `Response (JSON only):` 뒤에 예시 추가:

```json
{
  "retention_analysis": {
    "hook_strength": "strong",
    "hook_reason": "가격 앵커링으로 즉각적 시선 포착",
    "hook_scan": {
      "first_3s": {
        "appeal_type": "value",
        "text_banner": true,
        "text_banner_content": "8000원대라고...??!",
        "person_appear": true,
        "product_appear": true,
        "sound_change": false,
        "cut_count": 1,
        "dominant_element": "가격 충격 텍스트 배너"
      },
      "first_8s": {
        "appeal_type": "composition",
        "text_banner": true,
        "text_banner_content": "100% NFC 착즙",
        "person_appear": true,
        "product_appear": true,
        "sound_change": true,
        "cut_count": 3,
        "dominant_element": "제품 성분 강조"
      },
      "hook_type": "price",
      "summary": "가격 앵커링으로 즉각적 시선 포착 후 성분 차별화로 전환"
    },
    "rewatch_triggers": [{"time": 5.0, "trigger": "성분 비교 차트"}],
    "share_triggers": [{"time": 12.0, "trigger": "놀라운 가격 대비 품질"}],
    "comment_triggers": [{"time": 20.0, "trigger": "사용 후기 공감"}]
  },
  "dropoff_analysis": {
    "risk_zones": [{"time_range": [15, 20], "risk_level": "medium", "reason": "정보 밀도 낮은 구간"}],
    "safe_zones": [{"time_range": [0, 5], "reason": "가격 훅으로 시선 고정"}]
  }
}
```

---

## 5. P13 EVALUATE (`core/pipeline/p13_evaluate.py`)

### 5-1. core_persuasion 지시 강화

현재 399행:
```
"core_persuasion": "이 영상의 전체 소구를 한 문장으로 압축 (예: '편안함 + 스타일 = 속옷 없이도 되는 브라탑')"
```

변경:
```
"core_persuasion": "이 영상의 핵심 설득 공식을 한 문장으로 요약. '어떤 소구를 어떤 방식으로 전달해서 시청자를 설득하는가'를 담아야 함. 이 한 문장만 읽어도 영상의 성공 공식을 이해할 수 있어야 함. 좋은 예: '고가 이미지(10만원)를 먼저 심고 파격 할인가(2만원)로 전환하여 즉각적 구매 충동을 유발하는 가격 앵커링 전략', '100% 순수 원료라는 차별점을 반복 배치하고 실사용 후기로 신뢰를 쌓아 구매를 유도하는 신뢰 축적 전략'. 나쁜 예: '맛있는 딸기를 합리적 가격에 제공' (너무 일반적), '편안함 + 스타일' (키워드 나열, 문장이 아님)"
```

### 5-2. summary 역할 재정의

현재 348행:
```
"summary": "이 영상에서 가장 개선 효과가 클 1가지만 작성. 영상 요약(무엇을/어떻게)을 반복하지 마세요. 반드시 정량 근거(블록 비율, 변화량, 시간 등)를 포함하세요. 1~2문장.",
```

변경:
```
"summary": "이 영상의 전체적인 평가를 2~3문장으로 요약. 강점과 약점을 균형있게 포함하되, 가장 핵심적인 1가지 인사이트를 먼저 언급. 반드시 정량 근거(블록 비율, 변화량, 체크리스트 점수 등)를 포함. 영상 내용을 반복하지 말고 '분석 관점'에서 평가.",
```

### 5-3. alpha 21종 참조 추가

_LLM_PROMPT의 `## Coaching Context Rules` 앞에 새 섹션 추가:

```
## Alpha Techniques Reference (from P10 script analysis)
The script analysis includes alpha techniques tagged on each block. Use these in your coaching:

Emotion (감정 기법):
- empathy(공감), fomo(놓칠까봐), anticipation(기대감), relief(안도)
- curiosity(호기심), pride(자부심), nostalgia(향수), frustration(답답함)

Structure (구조 기법):
- reversal(반전), contrast(대비), repetition(반복), info_density(정보밀도)
- escalation(점층법), before_after(전후비교), problem_solution(문제→해결), story_arc(서사)

Connection (연결 기법):
- bridge_sentence(연결문장), rhythm_shift(리듬전환), callback(재언급)
- question_answer(질문→답변), pause_emphasis(일시정지강조)

When coaching, reference alpha techniques by Korean name:
- ✅ "이 구간에서 공감 기법이 효과적으로 사용됨"
- ✅ "반전 기법을 활용하면 시청자 몰입도를 높일 수 있음"
- ❌ "empathy technique" (영어 금지)
```

### 5-4. Output Rules에 알파 한국어 변환 추가

기존 Output Rules 목록 끝에 추가:
```
- empathy → "공감", fomo → "놓칠까봐", anticipation → "기대감"
- relief → "안도", curiosity → "호기심", pride → "자부심"
- nostalgia → "향수", frustration → "답답함"
- reversal → "반전", contrast → "대비", repetition → "반복"
- info_density → "정보 밀도", escalation → "점층법"
- before_after → "전후 비교", problem_solution → "문제→해결"
- story_arc → "서사", bridge_sentence → "연결 문장"
- rhythm_shift → "리듬 전환", callback → "재언급"
- question_answer → "질문→답변", pause_emphasis → "일시정지 강조"
```

---

## 완료 기준

- [ ] P07: 소구 7종 + 세부 18종 + 전략 5종 + JSON 예시
- [ ] P7.5: "price" → "value" + 타입 규칙
- [ ] P08: style 11종
- [ ] P09: hook_type 9종 + appeal_type 7종 + JSON 예시
- [ ] P13: core_persuasion 강화 + summary 재정의 + alpha 참조 + Output Rules
- [ ] Python syntax 전체 통과
- [ ] git commit 하지 말 것

## 하지 말 것
- ❌ P10 프롬프트 수정 (이미 완료)
- ❌ 프론트엔드 파일 수정
- ❌ 코드 로직 변경 (프롬프트 텍스트만 수정)
- ❌ temperature 변경 (이미 0으로 통일)
