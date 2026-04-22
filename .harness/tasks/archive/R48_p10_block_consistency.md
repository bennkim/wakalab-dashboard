# R48: P10 스크립트 분석 블록 분리 일관성 개선

> 상태: 승인됨
> 원본 명세서: `/Users/tymini/.openclaw/media/inbound/WAKALAB_P10_IMPROVEMENT_SPEC---55524357-6ee6-466f-b8d9-8b6511bd1763.md`
> 대상 파일: `core/pipeline/p10_script.py`
> 영향: 단일 분석, 크로스 분석 모두 (새로 분석하는 영상부터 적용)

---

## 0. 문제 요약

같은 내용의 영상을 분석하면 블록 수(5개 vs 11개)와 블록 타입 분류가 매번 달라짐.
- 원인 1: 블록 분리 기준 부재 (언제 합치고 쪼개는지 규칙 없음)
- 원인 2: 블록 타입 판단 기준 모호 (promotion vs benefit 등 혼동)
- 원인 3: Gemini 비결정성 (temperature > 0)

## 1. 변경 사항 3가지

### 1-1. Temperature 0으로 변경

**현재 코드** (`core/pipeline/p10_script.py` → `_call_gemini` 함수):
```python
config=types.GenerateContentConfig(
    response_mime_type="application/json",
    temperature=0.1,  # ← 현재값
)
```

**변경**:
```python
config=types.GenerateContentConfig(
    response_mime_type="application/json",
    temperature=0,  # ← 0으로 변경
)
```

### 1-2. 프롬프트 개선 — Rules 섹션 교체

**현재 프롬프트**의 `Rules:` 섹션 (아래 3줄):
```
Rules:
- block alpha = representative technique for the block
- alpha_summary = count ALL technique instances across ALL utterances in the video
- product_claim_ref = exact claim text from claims list, null if not linked
```

**위 섹션을 아래 전체로 교체**:

```
## Block Segmentation Rules (블록 분리 규칙):

### 원칙: 블록 경계는 "설득 의도가 바뀌는 지점"에서만 나눈다.

1. 같은 설득 의도(block type)가 연속되면 반드시 하나의 블록으로 합친다.
   - ❌ differentiation → differentiation → differentiation (3개로 분리)
   - ✅ differentiation (1개로 합침, text에 전체 내용 포함)
   - ❌ promotion → promotion → promotion (3개로 분리)
   - ✅ promotion (1개로 합침)

2. 하나의 블록 안에 여러 문장이 포함될 수 있다.
   - "당근 16.7개를 통째로 짜서 1리터를 꽉 채웠어요. 물 한 방울도 안 섞인 100% NFC 착즙. 설탕 없고 첨가물 없고 진짜 당근만 들어갑니다."
   → 모두 제품 차별화 의도 → differentiation 1개

3. 같은 block_type이 비연속으로 등장하는 것은 허용한다.
   - benefit → proof → benefit = 3블록 (사이에 다른 의도가 있으므로 별개)

4. hook은 항상 독립 블록이며, 영상 시작부터 첫 3초 이내로 한정한다.

5. cta는 항상 독립 블록이며, 영상 마지막의 행동 유도 구간이다.

6. 목표 블록 수 가이드:
   - 15~30초 영상: 4~7블록이 정상 범위
   - 30~60초 영상: 6~10블록이 정상 범위
   - 이 범위를 크게 벗어나면 과도하게 세분화하거나 과도하게 합친 것이 아닌지 재검토하라.


## Block Classification Decision Rules (블록 타입 판단 기준):

### 원칙: "이 문장(구간)의 1차 설득 목적이 무엇인가?"를 기준으로 판단한다.

### 혼동이 잦은 블록 쌍별 판단 기준:

### 1. promotion vs benefit
가격/할인/한정수량/쿠폰/증정/특가가 언급되면 → promotion
제품의 효과/결과/장점이 언급되면 → benefit
가격과 효과가 함께 언급되면, 가격이 주된 메시지이면 → promotion

예시:
- "8천 원대예요" → promotion (가격 정보)
- "피부가 좋아져요" → benefit (제품 효과)
- "8천 원대에 이런 효과를" → promotion (가격이 주, 효과는 부)
- "세 병 사면 레몬 스틱 한 박스까지 줍니다" → promotion (추가 혜택)
- "한정 수량 시크릿 특가" → promotion (한정/특가)

### 2. differentiation vs benefit
경쟁 제품 또는 일반 제품 대비 "다른 점"을 강조하면 → differentiation
제품 자체의 좋은 점/효과/결과를 설명하면 → benefit
판단 팁: "vs 무엇?"이 암시되면 differentiation

예시:
- "100% NFC 착즙, 물 한 방울 안 섞은" → differentiation (일반 주스 대비 차별화)
- "당근 16.7개를 통째로 짜서" → differentiation (다른 제품 대비 원료 함량 차별화)
- "마시면 아침이 상쾌해요" → benefit (사용 효과)
- "설탕 없고 첨가물 없고 진짜 당근만" → differentiation (일반 제품 대비 차별화)
- "비타민A가 하루 권장량의 300%" → differentiation (수치로 차별화)

### 3. social_proof vs benefit
화자 본인의 주관적 경험/의견이면 → benefit (sub: emotional 또는 sensory)
타인/다수의 반응/후기/선택을 인용하면 → social_proof

예시:
- "저는 피부가 좋아졌어요" → benefit (본인 경험)
- "후기가 쏟아지고 있어요" → social_proof (다수의 반응 인용)
- "100만 개 팔렸어요" → social_proof (다수의 선택)
- "아침마다 컨디션이 다르다는 후기가 쏟아져요" → social_proof (타인 후기 인용)
- "누적 판매 1위" → social_proof (다수의 선택)

### 4. authority vs social_proof
특정 전문가/기관/인증 1곳의 권위이면 → authority
다수의 선택/반응/후기이면 → social_proof

예시:
- "피부과 전문의가 추천한" → authority (전문가 1인)
- "식약처 인증" → authority (기관 1곳)
- "10만 명이 선택한" → social_proof (다수)
- "인스타에서 난리 난" → social_proof (다수의 반응)
- "의사 100명이 추천한" → 다수이지만 전문가 → authority (전문가 집단 권위)

### 5. promotion vs cta
가격/혜택 정보 전달이 주된 목적이면 → promotion
즉각적 행동 지시("~하세요", "지금 바로", "링크 클릭")가 주된 목적이면 → cta
혜택과 행동 지시가 함께 있으면, 마지막 문장이면 → cta, 중간이면 → promotion

예시:
- "8천 원대, 3병에 레몬 스틱 증정" → promotion (혜택 정보 전달)
- "지금 바로 밑에 링크 누르세요" → cta (행동 지시)
- "한정 수량이니까 지금 바로 구매하세요" → cta (행동 지시가 주)
- "스크롤 멈추지 마세요, 끝까지 보세요" → cta (행동 지시)

### 6. pain_point vs hook
영상 첫 3초 이내에 시선 포착이 목적이면 → hook
3초 이후에 고객의 고민/문제/불편을 제기하면 → pain_point
첫 3초에 문제 제기로 시선을 잡으면 → hook (위치 우선)

예시:
- [0:00] "이거 모르면 후회해요" → hook (첫 3초, 시선 포착)
- [0:00] "잠깐만요! 비밀 댓글 떴어요!" → hook (첫 3초, 시선 포착)
- [0:05] "피부 트러블 때문에 고민이시죠?" → pain_point (3초 이후, 문제 제기)
- [0:00] "피부 때문에 스트레스 받으시죠?" → hook (첫 3초이므로 hook)

### 7. differentiation vs proof
제품의 고유한 특징/스펙/성분을 설명하면 → differentiation
주장을 뒷받침하는 객관적 증거/데이터/실험을 보여주면 → proof

예시:
- "100% NFC 착즙" → differentiation (제품 스펙)
- "실제 성분 분석 결과표" → proof (객관적 증거)
- "당근 16.7개 함유" → differentiation (제품 스펙)
- "임상 시험에서 3주 만에 효과 입증" → proof (실험 결과)


## Output Rules:
- block alpha = representative technique for the block
- alpha_summary = count ALL technique instances across ALL utterances in the video
- product_claim_ref = exact claim text from claims list, null if not linked
- 위 블록 분리 규칙과 판단 기준을 반드시 따르라
- 블록 수가 목표 범위를 벗어나면 재검토하라
```

### 1-3. 코드 후처리 — 연속 동일 블록 강제 병합

`_normalize_response()` 함수 안에 `merge_consecutive_blocks()` 호출 추가.

**⚠️ 중요: time_range는 list [start, end]이다 (dict 아님)**

```python
def merge_consecutive_blocks(blocks: list[dict]) -> list[dict]:
    """같은 block_type이 연속이면 강제 병합.
    
    병합 시:
    - text: 공백으로 연결
    - time_range: [첫 블록 start, 마지막 블록 end]  ← list임!
    - utterances: 전체 합침
    - benefit_sub: 첫 블록의 값 유지
    - alpha: 첫 블록의 값 유지 (대표 기법)
    - product_claim_ref: non-null 중 첫 번째 유지
    - other_reason: non-null 중 첫 번째 유지
    """
    if not blocks:
        return blocks
    
    merged = [blocks[0].copy()]
    
    for block in blocks[1:]:
        prev = merged[-1]
        
        if block["block"] == prev["block"]:
            # 같은 타입 연속 → 병합
            prev["text"] = prev["text"].rstrip() + " " + block["text"].lstrip()
            
            # time_range 확장 — list [start, end]
            prev["time_range"][1] = block["time_range"][1]
            
            # utterances 합침
            prev_utt = prev.get("utterances") or []
            new_utt = block.get("utterances") or []
            prev["utterances"] = prev_utt + new_utt
            
            # product_claim_ref: non-null 우선
            if not prev.get("product_claim_ref") and block.get("product_claim_ref"):
                prev["product_claim_ref"] = block["product_claim_ref"]
            
            # other_reason: non-null 우선
            if not prev.get("other_reason") and block.get("other_reason"):
                prev["other_reason"] = block["other_reason"]
        else:
            merged.append(block.copy())
    
    return merged
```

**삽입 위치**: `_normalize_response()` 함수 맨 끝에 추가:
```python
def _normalize_response(data: dict) -> None:
    # ... 기존 정규화 코드 ...
    
    # ── 연속 동일 블록 강제 병합 ──
    original_count = len(data.get("blocks", []))
    data["blocks"] = merge_consecutive_blocks(data.get("blocks", []))
    merged_count = len(data["blocks"])
    
    if merged_count != original_count:
        logger.info("[P10] 블록 병합 | %d개 → %d개", original_count, merged_count)
    
    # flow_order 재생성
    data["flow_order"] = [b["block"] for b in data["blocks"]]
```

**alpha_summary**: 현재 Gemini가 block 단위로 1개씩 alpha 태깅. 병합 시 첫 블록 alpha가 유지되므로, alpha_summary는 Gemini 원본 유지. 병합으로 인한 재계산은 불필요 (utterances 합쳐지므로 원본 카운트 유효).

### 1-4. 로깅

`_call_gemini()` 안에 응답 후 로깅 추가:
```python
# Gemini 응답 파싱 직후
raw_block_count = len(data.get("blocks", []))
flow = [b["block"] for b in data.get("blocks", [])]
logger.info("[P10] Gemini 응답 | raw_blocks=%d, flow=%s", raw_block_count, flow)

# 연속 동일 감지
for i in range(1, len(flow)):
    if flow[i] == flow[i-1]:
        logger.warning("[P10] 연속 동일 블록 감지 | index=%d, type=%s", i, flow[i])
```

---

## 2. 변경 파일 목록

| 파일 | 변경 내용 |
|------|----------|
| `core/pipeline/p10_script.py` | temperature 0, 프롬프트 교체, merge_consecutive_blocks(), 로깅 |

**프론트 변경 없음. 백엔드만.**

---

## 3. 완료 기준

- [ ] `temperature=0` 설정
- [ ] PROMPT_TEMPLATE의 `Rules:` 섹션 → Block Segmentation Rules + Classification Decision Rules + Output Rules로 교체
- [ ] `merge_consecutive_blocks()` 함수 구현 (time_range는 list [start, end])
- [ ] `_normalize_response()`에서 병합 호출 + flow_order 재생성
- [ ] 로깅: 원본 블록 수, 병합 후 블록 수, 연속 동일 감지 warning
- [ ] `python3 -c "import ast; ast.parse(open('core/pipeline/p10_script.py').read()); print('OK')"` 통과
- [ ] 기존 ScriptOutput schema와 호환 (blocks 구조 변경 없음)

---

## 4. 하지 말 것

- ❌ 다른 파이프라인(P2, P4, P7 등) temperature 변경하지 말 것 (별도 R로 진행)
- ❌ ScriptOutput Pydantic 모델 변경하지 말 것
- ❌ P12(BUILD), P13(EVALUATE) 등 다른 파이프라인 파일 수정하지 말 것
- ❌ 프론트엔드 파일 수정하지 말 것
- ❌ RESPONSE_EXAMPLE 변경하지 말 것 (호환성)
