# R49: 크로스 분석 — 대본 원문 컨텍스트 추가

> 상태: Plan 작성 완료 — **승인 대기**
> 작성일: 2026-03-16
> 영향 범위: 크로스 분석 Gemini 프롬프트 (단일 분석 영향 없음)

---

## 0. 문제 정의

### 0.1 현상
크로스 분석에서 거의 같은 대본의 영상 2개를 비교했을 때, **가짜 차이**가 보고됨.
- P10 블록 분리가 영상마다 달라서 (5블록 vs 11블록)
- RecipeJSON 수치가 미세하게 달라서 (소구 비율 42% vs 25%)
- Gemini가 이 수치 차이를 "의미 있는 차이"로 해석

### 0.2 근본 원인
크로스 분석 Gemini 프롬프트에 **RecipeJSON 요약만** 전달하고 **대본 원문이 없음**.
→ Gemini가 실제 대본 내용을 볼 수 없어서, P10 분석 결과의 수치 차이만으로 판단.
→ 대본이 거의 같은데도 "소구 전략이 다르다"는 잘못된 인사이트 생성.

### 0.3 해결 방향
크로스 분석 Gemini 프롬프트에 **각 영상의 대본 원문**을 추가.
→ Gemini가 수치 + 대본 모두 보고 판단.
→ "대본은 거의 같지만 P10 분석 결과가 다른" 케이스를 정확하게 식별.

### 0.4 이 작업과 R48의 관계
- **R48** (P10 개선): 단일 분석의 블록 분리 일관성 향상 → 새로 분석하는 영상부터 적용
- **R49** (이 작업): 크로스 분석이 대본 원문을 직접 참조 → P10 오차에 영향 안 받음
- **둘 다 필요**: R48로 단일 분석 품질 올리고, R49로 크로스 분석이 P10 오차를 자체 보정

---

## 1. 데이터 소스

### 1.1 `results.stt_json` — ❌ 사용 불가
- 대부분의 레코드에서 `stt_json`이 null
- 값이 있어도 `segments: []`, `full_transcript: ""` (빈 데이터)
- 3개 레코드만 존재, 모두 `narration_type: "silent"` (무음 영상)

### 1.2 `recipe_json.script.blocks[].text` — ✅ 사용
- 모든 분석 완료 영상에 존재
- 각 블록의 대본 텍스트 + time_range 포함
- 이미 `_fetch_recipe_jsons()`로 recipe_json을 가져오고 있으므로 추가 DB 조회 불필요

### 1.3 대본 추출 함수

```python
def _extract_script_text(recipe_json: dict) -> str:
    """recipe_json에서 대본 원문을 시간순 텍스트로 추출.
    
    Returns:
        "[0:00] 잠깐, 잠깐, 잠깐만요!\n[0:01] 지금 비밀 댓글 떴어요!\n..."
        또는 "" (대본 없음)
    """
    script = recipe_json.get("script", {})
    blocks = script.get("blocks", [])
    if not blocks:
        return ""
    
    lines = []
    for block in blocks:
        text = block.get("text", "").strip()
        time_range = block.get("time_range", [0, 0])
        if text and isinstance(time_range, list) and len(time_range) >= 1:
            start = time_range[0]
            minutes = int(start // 60)
            seconds = int(start % 60)
            lines.append(f"[{minutes}:{seconds:02d}] {text}")
    
    return "\n".join(lines)
```

---

## 2. 프롬프트 변경

### 2.1 현재 구조 (`generate_cross_insights()`)

```python
summaries_parts = []
for label, rj, jid in zip(video_labels, recipe_jsons, job_ids):
    s = extract_recipe_summary(rj)
    summaries_parts.append(f"Video {label} (job_id: {jid}):\n{json.dumps(s, ...)}")

video_data_text = "\n\n".join(summaries_parts)
```

### 2.2 변경 후

```python
summaries_parts = []
for label, rj, jid in zip(video_labels, recipe_jsons, job_ids):
    s = extract_recipe_summary(rj)
    script_text = _extract_script_text(rj)
    
    part = f"Video {label} (job_id: {jid}):\n{json.dumps(s, ensure_ascii=False, indent=2)}"
    if script_text:
        part += f"\n\n[Script {label}]\n{script_text}"
    summaries_parts.append(part)

video_data_text = "\n\n".join(summaries_parts)
```

### 2.3 프롬프트 지침 추가

벤치마크 모드와 패턴 모드 **양쪽 프롬프트의 [RULES] 섹션**에 아래 2개 규칙 추가:

```
- Each video includes its STT script transcript ([Script A], [Script B], ...).
  Use the script to verify whether numerical differences in the analysis reflect 
  actual content differences or are artifacts of analysis variance.
- If two videos have very similar scripts but different analysis numbers, 
  prioritize the script content and report them as "similar strategy" rather than 
  highlighting numerical differences as meaningful.
```

### 2.4 토큰 영향

- 30초 영상 대본 ≈ 100~200자 (한국어) ≈ 50~100 토큰
- 2개 영상 = 100~200 토큰 추가
- 현재 프롬프트 대비 약 5~10% 토큰 증가 → 비용/속도 영향 미미

---

## 3. 변경 파일

| 파일 | 변경 내용 |
|------|----------|
| `backend/app/services/compare.py` | `_extract_script_text()` 함수 추가 |
| `backend/app/services/compare.py` | `generate_cross_insights()` 내 대본 삽입 + 프롬프트 규칙 추가 |

**프론트 변경 없음. 백엔드만.**

---

## 4. 완료 기준

- [ ] `_extract_script_text()` 함수 구현
- [ ] `generate_cross_insights()`에서 각 영상의 대본을 `[Script A]`, `[Script B]` 형태로 삽입
- [ ] 벤치마크 + 패턴 양쪽 프롬프트 [RULES]에 대본 참조 지침 2개 추가
- [ ] script.blocks가 없는 영상은 대본 섹션 생략 (에러 없음)
- [ ] `python3 -c "import ast; ast.parse(open('backend/app/services/compare.py').read()); print('OK')"` 통과
- [ ] 로깅: `[CROSS] Script 추가 | video={label}, script_length={len}자` INFO 로그

---

## 5. 하지 말 것

- ❌ `results.stt_json` 사용하지 말 것 (대부분 null/빈 데이터)
- ❌ `extract_recipe_summary()` 함수 자체를 수정하지 말 것
- ❌ 프론트엔드 파일 수정하지 말 것
- ❌ 기존 프롬프트의 JSON 출력 스키마를 변경하지 말 것
- ❌ 다른 파이프라인 파일 수정하지 말 것

---

## 6. 테스트

배포 후 동일 브랜드(아이엠) 당근주스 영상 2개로 크로스 분석 실행:
- **기대**: "유사한 대본 구조를 가진 영상" 또는 "거의 동일한 전략"으로 인사이트 표시
- **기대하지 않음**: "소구 비율이 42% vs 25%로 다르다" 같은 가짜 차이 보고

---

*이 작업은 R48(P10 블록 일관성)과 별개이며, 크로스 분석의 "가짜 차이" 문제를 근본적으로 해결합니다.*
