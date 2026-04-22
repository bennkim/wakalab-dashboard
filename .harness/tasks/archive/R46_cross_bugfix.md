# R46: 크로스 분석 버그 수정 + 안정화

## 참조
- 버그 가이드: `/Users/tymini/.openclaw/media/inbound/WAKALAB_CROSS_BUGFIX_GUIDE---21d3f709-7f6d-475c-8622-b48b04d2569a.md`
- 명세서: `docs/WAKALAB_CROSS_ANALYSIS_SPEC.md`

## 수정 순서

### 1. BUG-2: [object Object] 표시 (🔴 필수)
**파일**: `backend/app/services/compare.py` → `_extract_value()` 함수

**원인**: `_extract_value()`가 중첩 객체를 그대로 반환
- `first_3s_dynamics`: `engagement.retention_analysis.hook_scan` 객체 전체가 들어감 → `.first_3s` 숫자만 추출
- `voice_type`: `meta.audio` 또는 `style.audio` 객체 전체 → voice/music/sfx 문자열 조합

**수정**: `_extract_value()` 내부에서 key별로 값 추출 로직 분기:
```python
if key == "first_3s_dynamics":
    hook_scan = recipe.get("engagement", {}).get("retention_analysis", {}).get("hook_scan", {})
    if isinstance(hook_scan, dict):
        return {"value": hook_scan.get("first_3s"), "raw_value": _safe_float(hook_scan.get("first_3s")), ...}
    
if key == "voice_type":
    audio = recipe.get("style", {}).get("audio", recipe.get("meta", {}).get("audio", {}))
    if isinstance(audio, dict):
        parts = [k for k in ["voice", "music", "sfx", "narration"] if audio.get(k)]
        return {"value": ", ".join(parts) if parts else None, ...}
```

**프론트**: `StructureComparisonTable.tsx`에서도 object 방어 — `typeof value === 'object'`이면 JSON.stringify 또는 특정 키 추출

### 2. BUG-5: ★ 우위 표시 완성
**파일**: `backend/app/services/compare.py` → `_determine_winner()`

이미 `_WINNER_HIGHER`, `_WINNER_STRONG` 상수와 `_determine_winner()` 함수가 있음. BUG-2 수정으로 `raw_value`가 정상적으로 추출되면 자동 동작할 가능성 높음.

추가 확인:
- `hook_strength`: `_HOOK_STRENGTH_ORDER` 사용하는지
- `avg_cut_duration` (cut_avg_duration): 짧을수록 좋음 → `_WINNER_LOWER` 추가 필요할 수 있음
- **프론트**: ★ 표시 렌더링이 `winner_video_id` 기반으로 동작하는지 확인

### 3. BUG-3+4: null → "—" 처리
**파일**: 
- `frontend/src/components/Compare/StructureComparisonTable.tsx`
- `backend/app/services/compare.py` → `_extract_value()`

**수정**:
- 프론트: 모든 셀에서 `value ?? '—'` 또는 `value || '—'` 적용
- 백엔드: `_extract_value()`에서 null 반환 시 `{"value": null}` → 프론트에서 "—" 처리

### 4. BUG-1: 벤치마크 모드 핵심발견/인사이트 미표시 (🔴 필수)
**파일**: `backend/app/services/compare.py` → `generate_cross_insights()`

**디버깅 순서**:
1. DB에서 벤치마크 모드 compare_jobs의 `cross_analysis_json` 확인:
   ```python
   from supabase import create_client
   sb = create_client(SUPABASE_URL, SUPABASE_KEY)
   r = sb.table('compare_jobs').select('cross_analysis_json').eq('mode', 'benchmark').order('created_at', desc=True).limit(1).execute()
   # summary, insights 내용 확인
   ```
2. `generate_cross_insights()`에서 mode == "benchmark" 분기 프롬프트 확인
3. Gemini 응답에 summary/insights가 있는지 → 파싱 문제인지 프롬프트 문제인지 판단

**수정**: 
- 벤치마크 프롬프트에 `summary` + `insights` 출력 명시 확인
- 벤치마크 insights: `differences` = 개선 포인트(메인), `commonalities` = 유지할 강점(부가)
- 프론트 `InsightsSection.tsx`: mode === 'benchmark'일 때 섹션 제목/순서 변경

### 5. BUG-6: 소구 매핑 확인 (🟢 개선)
**파일**: `backend/app/services/compare.py` → `build_appeal_comparison()`

실데이터 확인 후 판단. 같은 브랜드 제품이면 정상일 수 있음.

### 6. 로깅 추가
주인님 가이드의 2.1/2.2 섹션 참조하여 핵심 로깅 삽입:
- `compare_worker.py`: Step 1~8 INFO 로그
- `compare.py`: `generate_cross_insights()` 내 Gemini 프롬프트/응답/파싱 로그
- `compare.py`: `_extract_value()` 내 object 타입 감지 WARN 로그

## 완료 기준
- [ ] [object Object] 표시 없음 (BUG-2)
- [ ] 수치형 5개 항목 ★ 표시 (BUG-5)
- [ ] null 셀 → "—" 표시 (BUG-3, BUG-4)
- [ ] 벤치마크 모드 핵심발견+인사이트 정상 표시 (BUG-1)
- [ ] 백엔드 INFO 로깅 삽입
- [ ] `npm run build` 에러 없음
- [ ] Python syntax 에러 없음
