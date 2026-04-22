# R64: P10 영상 입력 제거 + STT/Temporal DB 저장

## 목적
1. P10(SCRIPT)에서 불필요한 영상 입력을 제거하여 같은 대본의 영상에서 일관된 블록 분류 결과를 보장한다.
2. P1(STT) 결과와 P5(Temporal) 결과를 results 테이블에 저장하여, 향후 온톨로지(analysis_utterances, analysis_cuts) 구현 기반을 마련한다.

## 설계

### A. P10 영상 입력 제거

현재 P10이 Gemini에 영상+텍스트를 함께 보내고 있으나, P10의 역할은 STT 텍스트 기반 대본 구조 분석이므로 영상이 불필요하다. 영상을 포함하면 같은 대본이라도 영상 프레임 차이에 의해 블록 분류가 달라지는 비결정성이 발생한다.

**수정:**
- `core/pipeline/p10_script.py`의 `_call_gemini()`에서 `from_uri` (영상) 제거
- contents에 텍스트만 포함: `[types.Part.from_text(text=prompt)]`
- `run()` 함수에서 `upload_video()` 호출 제거
- `run()` 함수 시그니처에서 `video_path` 파라미터는 유지하되 사용하지 않음 (orchestrator 호환성)

### B. STT/Temporal DB 저장

현재 P1(STT)과 P5(Temporal) 결과가 메모리에서만 사용되고 DB에 저장되지 않아 results.stt_json, results.temporal_json이 모두 비어있다.

**수정:**
- `backend/app/worker.py`의 results INSERT 후, pipeline_result에서 P1/P5 결과를 추출하여 UPDATE
- pipeline_result.phase_results에 "P1_STT"와 "P5_TEMPORAL" 키로 결과가 저장되어 있음
- Pydantic 모델을 JSON dict로 변환하여 stt_json, temporal_json 컬럼에 저장

## 산출물

### 1. `core/pipeline/p10_script.py` 수정

```python
# 변경 전
async def _call_gemini(client, uploaded_file: types.File, prompt: str):
    response = await client.aio.models.generate_content(
        model=MODEL,
        contents=[
            types.Part.from_uri(file_uri=uploaded_file.uri, mime_type=uploaded_file.mime_type),
            types.Part.from_text(text=prompt),
        ],
        ...
    )

# 변경 후
async def _call_gemini(client, prompt: str):
    response = await client.aio.models.generate_content(
        model=MODEL,
        contents=[
            types.Part.from_text(text=prompt),
        ],
        ...
    )
```

`run()` 함수도 수정:
```python
# 변경 전
async def run(video_path, output_dir, stt_output, scan_output, product_output, api_key, output_language):
    client = make_client(api_key)
    uploaded = upload_video(video_path, client=client)  # ← 제거
    prompt = _build_prompt(...)
    result, usage = await _call_gemini(client, uploaded, prompt)  # uploaded 제거

# 변경 후
async def run(video_path, output_dir, stt_output, scan_output, product_output, api_key, output_language):
    client = make_client(api_key)
    prompt = _build_prompt(...)
    result, usage = await _call_gemini(client, prompt)  # 텍스트만
```

### 2. `backend/app/worker.py` 수정

results INSERT 직후 stt_json, temporal_json UPDATE 추가:

```python
# results INSERT 후 추가
if result_id:
    update_fields = {}
    
    # P1 STT 결과 저장
    p1_result = pipeline_result.phase_results.get("P1_STT")
    if p1_result and hasattr(p1_result, "model_dump"):
        update_fields["stt_json"] = p1_result.model_dump(mode="json")
    
    # P5 Temporal 결과 저장
    p5_result = pipeline_result.phase_results.get("P5_TEMPORAL")
    if p5_result and hasattr(p5_result, "model_dump"):
        update_fields["temporal_json"] = p5_result.model_dump(mode="json")
    elif isinstance(p5_result, dict):
        update_fields["temporal_json"] = p5_result
    
    if update_fields:
        _supabase().table("results").update(update_fields).eq("id", result_id).execute()
```

## 수용 기준 (Acceptance Criteria)

### 자동 검증 가능 (check-acceptance.sh)
- [ ] `npm run build` 통과
- [ ] `python -m py_compile core/pipeline/p10_script.py` 통과
- [ ] `python -m py_compile backend/app/worker.py` 통과
- [ ] `grep -c "from_uri\|upload_video" core/pipeline/p10_script.py` = 0 (영상 관련 코드 제거됨)
- [ ] `grep "stt_json\|temporal_json" backend/app/worker.py` — 저장 코드 존재

### AI 리뷰 검증 (ai-review.sh)
- [ ] P10 run() 함수 시그니처에서 video_path 파라미터 유지 (orchestrator 호환)
- [ ] orchestrator.py에서 P10 호출 부분 변경 불필요 확인
- [ ] stt_json/temporal_json 저장 실패 시 분석 전체가 실패하지 않음 (try-except)
- [ ] 하드코딩된 시크릿 없음

### 파괴 테스트 (ai-break.sh)
- [ ] P1이 None일 때 (음성 없는 영상) stt_json 저장 시 크래시 없음
- [ ] P5가 None일 때 (P3 실패) temporal_json 저장 시 크래시 없음
- [ ] P10이 영상 없이 정상 동작 (텍스트만으로 블록 분류)

## 파일 목록

| 파일 | 신규/수정 | 설명 |
|------|----------|------|
| `core/pipeline/p10_script.py` | 수정 | 영상 입력 제거, 텍스트만 Gemini 전송 |
| `backend/app/worker.py` | 수정 | results 저장 후 stt_json/temporal_json UPDATE |

## 비고
- orchestrator.py 변경 불필요 — video_path 파라미터는 유지하되 내부에서 사용하지 않음
- 기존 208건의 stt_json/temporal_json은 비어있으므로, 향후 백필 스크립트 별도 검토
- P10 비용 절감 효과: 영상 토큰 제거 → 건당 ~$0.005 절약 예상 (input 토큰 감소)
