# R94 상세 구현 명세서 — 나머지 코드 리뷰 항목

---

## T1: Supabase/S3 클라이언트 싱글톤 (HIGH)

**파일**: `backend/app/services/storage.py`

**현재**: 매 호출마다 `create_client()`, `boto3.client()` 새로 생성

**수정**:
```python
import threading

_sb_client = None
_s3_client = None
_lock = threading.Lock()

def _supabase():
    """Supabase 클라이언트 싱글톤."""
    global _sb_client
    if _sb_client is None:
        with _lock:
            if _sb_client is None:
                _sb_client = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)
    return _sb_client

def _s3():
    """S3 클라이언트 싱글톤."""
    global _s3_client
    if _s3_client is None:
        with _lock:
            if _s3_client is None:
                _s3_client = boto3.client(
                    "s3",
                    endpoint_url=R2_ENDPOINT,
                    aws_access_key_id=R2_ACCESS_KEY_ID,
                    aws_secret_access_key=R2_SECRET_ACCESS_KEY,
                    config=BotoConfig(signature_version="s3v4"),
                    region_name="auto",
                )
    return _s3_client
```

---

## T2: P12 _majority() 빈 리스트 방어 (HIGH)

**파일**: `core/pipeline/p12_build.py` 라인 77

**현재**:
```python
def _majority(values: list[str]) -> str:
    return Counter(values).most_common(1)[0][0]
```

**수정**:
```python
def _majority(values: list[str]) -> str:
    """리스트에서 최빈값 반환. 빈 리스트면 'unknown'."""
    if not values:
        return "unknown"
    return Counter(values).most_common(1)[0][0]
```

---

## T3: P10 word_indices 범위 초과 방어 (HIGH)

**파일**: `core/pipeline/p10_script.py` 라인 ~128

**현재**:
```python
words = [stt_output.words[i] for i in word_indices]
```

**수정**:
```python
max_idx = len(stt_output.words) - 1
valid_indices = [i for i in word_indices if 0 <= i <= max_idx]
if not valid_indices:
    continue
words = [stt_output.words[i] for i in valid_indices]
```

---

## T4: Phase None 입력 방어 코드 (HIGH)

**파일**: `core/orchestrator.py`

현재 P3가 None이면 P4가 빈 timestamps로 실행됨.
각 병렬 그룹 후 critical Phase 결과 체크 추가.

병렬① 이후 (p3_result 체크):
```python
    # P3 실패 시 파이프라인 중단 (프레임 없으면 분석 불가)
    if p3_result is None:
        logger.error("P3_EXTRACT 실패 — 파이프라인 중단")
        return PipelineResult(
            recipe=None,
            phase_results=phase_results,
            phase_times=phase_times,
            total_time=round(time.perf_counter() - t_start, 2),
        )
```

병렬① 이후 p2_result 체크에도 동일 패턴 적용 (P2 없으면 제품 정보 없음 → 분석 의미 없음).
P1 실패는 허용 (STT 없어도 영상 분석 가능).

---

## T5: 프레임 디스크 정리 (HIGH)

**파일**: `core/orchestrator.py`

run_pipeline() 마지막 finally 블록에 프레임 디렉토리 정리 추가:

```python
    # ── 프레임 디렉토리 정리 ──
    frames_dir = Path(output_dir) / "frames"
    if frames_dir.exists():
        import shutil
        try:
            shutil.rmtree(frames_dir)
            logger.info("Cleaned up frames directory: %s", frames_dir)
        except OSError as e:
            logger.warning("Failed to cleanup frames: %s", e)
```

run_pipeline 끝부분, recipe JSON 저장 이후 + PipelineResult 반환 직전에 추가.

---

## T6: EventTracker env var 미설정 경고 (MEDIUM)

**파일**: `frontend/src/lib/tracker/EventTracker.ts`

생성자에서 Supabase URL 미설정 시 경고:
```typescript
constructor() {
    // ... 기존 코드
    if (!import.meta.env.VITE_SUPABASE_URL) {
        console.warn('[EventTracker] VITE_SUPABASE_URL not set — events will not be tracked');
    }
}
```

---

## T7: Rate limiting 전체 적용 (MEDIUM)

**파일**: `backend/app/main.py` 또는 미들웨어

현재 `/upload-url`, `/analyze`에만 적용됨.
전체 API에 기본 rate limit 추가:

```python
# main.py에 글로벌 미들웨어 추가
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

limiter = Limiter(key_func=get_remote_address, default_limits=["60/minute"])
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
```

**주의**: slowapi가 설치되어 있는지 확인 필요 (`pip show slowapi` 또는 requirements.txt 확인). 없으면 이 항목은 건너뛰고 주석으로 TODO 남길 것.

---

## T8: Report 컴포넌트 null 체크 강화 (HIGH)

가장 크래시 위험이 높은 접근 패턴 수정:

**파일**: `frontend/src/components/Report/tabs/TabTimeline.tsx`
```typescript
// 현재
const blocks = data.script?.blocks || [];
// 이미 안전 — 유지

// 추가 방어: UnifiedTimeline에 전달 전
const scenes = data.visual?.scenes || [];
```

**파일**: `frontend/src/components/Report/UnifiedTimeline.tsx`
상단에 null guard 추가:
```typescript
if (!data.visual?.rhythm?.attention_curve?.points?.length) {
    return <p className="text-sm text-gray-400 p-4">에너지 데이터가 없습니다.</p>;
}
```

**파일**: `frontend/src/components/Report/BlockCards.tsx`
```typescript
// 블록이 없으면 early return
if (!data.script?.blocks?.length) return null;
```

---

## 검증
```bash
python3 -c "import ast, pathlib; [ast.parse(p.read_text()) for p in pathlib.Path('core').rglob('*.py') if '__pycache__' not in str(p)]; [ast.parse(p.read_text()) for p in pathlib.Path('backend/app').rglob('*.py') if '__pycache__' not in str(p)]; print('OK')"
cd frontend && npm run build
```

## 커밋
```
R94: robustness — singleton clients, null guards, frame cleanup, rate limiting
```
