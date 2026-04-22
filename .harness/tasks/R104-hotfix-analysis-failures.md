# R104: 분석 실패 핫픽스 3건

## 배경
"세연보살" 영상 분석 2건 모두 실패. Cloud Run 로그에서 3가지 에러 확인.

---

## Fix 1: P13 JSON 응답 잘림 방지

### 파일: `core/pipeline/p13_evaluate.py`

### 문제
- line 262~: `_call_llm()`에서 Gemini 호출 시 `max_output_tokens` 미지정
- Gemini가 긴 한국어 코칭 텍스트 생성 중 output limit에 걸려 JSON이 중간에 잘림
- `json.loads(response.text)` → `JSONDecodeError: Unterminated string`
- 5회 retry해도 동일 에러 반복

### 수정 내용
1. `GenerateContentConfig`에 `max_output_tokens=8192` 추가 (line ~268 config= 파라미터 안)
2. `json.loads` 전에 `finish_reason` 체크 추가:
   ```python
   # response.candidates[0].finish_reason이 "MAX_TOKENS"이면
   # truncation 경고 로그 남기고 retry
   ```
3. retry 시 truncation이면 wait 없이 즉시 재시도 (잘린 건 기다려도 같으니까)

### 위치 상세
- line 22: `MODEL = "gemini-2.5-flash"` 아래에 `MAX_OUTPUT_TOKENS = 8192` 상수 추가
- line 266~268: `config=types.GenerateContentConfig(` 블록 안에 `max_output_tokens=MAX_OUTPUT_TOKENS,` 추가
- line 325: `return json.loads(response.text)` 전에 finish_reason 체크 로직 삽입

---

## Fix 2: 썸네일 생성 에러 방어

### 파일: `backend/app/services/thumbnail.py`

### 문제
- `_generate_cover_thumbnail()` line 95: `duration = float(result.stdout.strip())`
- ffprobe가 빈 문자열 반환하면 `ValueError: could not convert string to float: ''`
- 이 에러가 전체 분석을 멈춤

### 수정 내용
- `_generate_cover_thumbnail()` 전체를 try/except로 감싸기
- ffprobe 결과가 빈 문자열이면 duration=0 fallback + 경고 로그
- 썸네일 실패해도 분석 결과에는 영향 없도록 (이미 worker.py에서 호출하는데, 실패 시 그냥 넘어가야 함)

### 위치 상세
- line 91~: `_generate_cover_thumbnail` 함수
- line 95: `duration = float(result.stdout.strip())` → try/except ValueError 추가
  ```python
  stdout = result.stdout.strip()
  if not stdout:
      logger.warning(f"[pipeline:{job_id[:8]}] ffprobe returned empty duration, skipping cover thumbnail")
      return
  duration = float(stdout)
  ```

---

## Fix 3: results 조회 중복 row 방어

### 파일: `backend/app/routes/jobs.py`

### 문제
- line 104~110: `get_result()` 에서 results 테이블 조회 시 `.single()` 사용
- 같은 job_id로 results가 2개 이상 존재하면 `PGRST116: The result contains 2 rows`
- 원인: 동일 영상 재분석 시 이전 result가 남아있음

### 수정 내용
- line 104~110의 results 조회:
  ```python
  # 변경 전
  .eq("job_id", job_id)
  .single()
  
  # 변경 후
  .eq("job_id", job_id)
  .order("created_at", desc=True)
  .limit(1)
  .single()
  ```
- 가장 최신 result를 가져오도록 변경
- line 270의 SSE event_generator 내 job_check도 동일 패턴이지만 이쪽은 jobs 테이블이라 job_id가 PK → 중복 없음, 수정 불필요

---

## 완료 기준
- [ ] P13에서 max_output_tokens=8192 설정됨
- [ ] P13에서 finish_reason MAX_TOKENS 감지 시 재시도
- [ ] 썸네일 생성 실패해도 분석이 계속 진행됨
- [ ] results 중복 row 있어도 최신 1개 반환
- [ ] `cd core && python -c "from pipeline.p13_evaluate import *; print('OK')"` 성공
- [ ] `cd backend && python -c "from app.routes.jobs import *; print('OK')"` 성공
- [ ] `cd backend && python -c "from app.services.thumbnail import *; print('OK')"` 성공

## 주의사항
- P13 프롬프트 텍스트는 수정하지 말 것 (v203에서 이미 최적화됨)
- response_schema 구조 변경 금지
- worker.py는 수정하지 말 것
