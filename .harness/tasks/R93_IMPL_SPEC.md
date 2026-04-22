# R93 상세 구현 명세서 — Tier 2/3 안정성 + 품질 패치

---

## T1: Soniox/retry.py에서 동기 sleep 사용 (HIGH)

**파일**: `backend/app/services/retry.py` 라인 87

**현재**: `time.sleep(delay)` — async 컨텍스트에서 이벤트 루프 블로킹

**수정**: worker.py에서 retry가 동기적으로 호출되므로 (asyncio.run 내부), 현재는 문제 없음.
다만 향후 async 전환 대비 — 주석만 추가:
```python
# NOTE: worker.py가 동기 컨텍스트(asyncio.run)에서 호출하므로 time.sleep OK.
# async 워커 전환 시 asyncio.sleep으로 변경 필요.
time.sleep(delay)
```

**실제 수정 없음 — 주석만.**

---

## T2: Health check에 의존성 상태 포함 (MEDIUM)

**파일**: `backend/app/main.py` 라인 55~58

**현재**:
```python
@app.get("/api/health")
async def health():
    return {"status": "ok"}
```

**수정**:
```python
@app.get("/api/health")
async def health():
    checks = {"api": "ok"}
    # Supabase 연결 확인
    try:
        from app.services.storage import _supabase
        sb = _supabase()
        sb.table("jobs").select("id").limit(1).execute()
        checks["supabase"] = "ok"
    except Exception as e:
        checks["supabase"] = f"error: {str(e)[:100]}"
    
    overall = "ok" if all(v == "ok" for v in checks.values()) else "degraded"
    return {"status": overall, "checks": checks}
```

---

## T3: Supabase placeholder 기본값 제거 (HIGH)

**파일**: `frontend/src/lib/supabase.ts` 라인 3~4

**현재**:
```typescript
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://placeholder.supabase.co';
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'placeholder-anon-key';
```

**수정**:
```typescript
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
  console.error('[Supabase] VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY not set');
}
```

---

## T4: config.py 시크릿 기본값 제거 + 시작 시 검증 (HIGH → MEDIUM)

**파일**: `backend/app/config.py`

**변경**: 기본값 제거는 prod에서 env var가 항상 설정되어 있으므로 위험하진 않지만, 시작 시 검증 추가.

라인 20 이후에 추가:
```python
# ── 필수 환경변수 검증 (production 모드) ──
if ENVIRONMENT == "production":
    _required = ["SUPABASE_URL", "SUPABASE_SERVICE_KEY", "GEMINI_API_KEY", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY"]
    _missing = [k for k in _required if not os.getenv(k)]
    if _missing:
        raise RuntimeError(f"Missing required env vars for production: {', '.join(_missing)}")
```

---

## T5: ADMIN_IDS 하드코딩 제거 (MEDIUM)

**파일**: `backend/app/routes/admin_api.py` 라인 55~57

**현재**:
```python
ADMIN_IDS = [
    s.strip()
    for s in os.getenv("ADMIN_IDS", "f078b89f-4ab3-40af-8829-154e354fa351").split(",")
```

**수정**:
```python
ADMIN_IDS = [
    s.strip()
    for s in os.getenv("ADMIN_IDS", "").split(",")
    if s.strip()
]
```

**주의**: Cloud Run에 ADMIN_IDS env var가 설정되어 있는지 확인 필요. 안 되어 있으면 어드민 접근 불가.

---

## T6: 프론트엔드 에러 핸들링 개선 (HIGH)

**파일**: catch 비우기 35곳 중 **핵심 API 호출만** 수정

수정 대상 (사용자에게 영향 있는 것만):
- `frontend/src/contexts/AuthContext.tsx:79` — `.catch(() => {})` → `.catch((e) => console.warn('[Auth] session refresh failed:', e))`
- `frontend/src/hooks/useCompare.ts:74,85` — `.catch(() => {})` → `.catch((e) => console.warn('[Compare]', e))`
- `frontend/src/components/radar/SearchTab.tsx:41` — `.catch(() => {})` → `.catch((e) => console.warn('[Radar] recent searches:', e))`

**수정하지 않을 것** (의도적 무시가 맞는 것):
- `VideoPlayer.tsx:23` — `video.play().catch()` — 브라우저 autoplay 정책상 정상
- `api/*.ts` — 이미 에러 메시지 처리 중 (detail 추출)

---

## T7: SSRF 방어 — URL 다운로드 도메인 화이트리스트 (MEDIUM)

**파일**: URL 다운로드 로직이 있는 파일 확인 필요

```bash
grep -rn "download\|requests.get.*url\|urllib\|httpx" backend/app/ --include="*.py" | grep -v __pycache__
```

찾아서 도메인 화이트리스트 추가:
```python
ALLOWED_DOMAINS = {"instagram.com", "tiktok.com", "youtube.com", "youtu.be", "reels"}

def _validate_url(url: str) -> bool:
    from urllib.parse import urlparse
    host = urlparse(url).hostname or ""
    return any(host.endswith(d) for d in ALLOWED_DOMAINS)
```

---

## T8: Gemini 업로드 캐시 TTL (MEDIUM)

**파일**: `core/gemini_utils.py`

**현재**: `_upload_cache: dict[str, types.File] = {}` — 무한 증가

**수정**: 간단한 TTL 로직 추가
```python
import time as _time

_upload_cache: dict[str, tuple[types.File, float]] = {}  # (file, timestamp)
_CACHE_TTL = 3600  # 1시간 (Gemini 파일은 48시간 유효)

def _get_cached(abs_path: str) -> types.File | None:
    if abs_path in _upload_cache:
        cached_file, cached_at = _upload_cache[abs_path]
        if _time.time() - cached_at < _CACHE_TTL:
            return cached_file
        del _upload_cache[abs_path]
    return None

def _set_cache(abs_path: str, file: types.File) -> None:
    _upload_cache[abs_path] = (file, _time.time())
```

upload_video()에서 기존 캐시 조회를 `_get_cached()`, 저장을 `_set_cache()`로 변경.

---

## 커밋
```
R93: tier 2/3 — health check, placeholder cleanup, admin ids, error handling, cache ttl
```

## 검증
```bash
python3 -c "import ast, pathlib; [ast.parse(p.read_text()) for p in pathlib.Path('core').rglob('*.py') if '__pycache__' not in str(p)]; [ast.parse(p.read_text()) for p in pathlib.Path('backend/app').rglob('*.py') if '__pycache__' not in str(p)]; print('OK')"
cd frontend && npm run build
```
