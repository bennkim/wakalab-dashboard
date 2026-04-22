# R92 상세 구현 명세서

> 포지(Coder Agent) 작업 지침. 베타 전 보안 긴급 패치 4건.

---

## T1: 분석 결과 소유권 검증 (CRITICAL)

**파일**: `backend/app/routes/jobs.py`

### 변경 1: get_result() — 라인 97~

**현재 코드**:
```python
@router.get("/results/{job_id}")
async def get_result(job_id: str, user: dict = Depends(get_current_user)):
    supabase = get_supabase()
    response = (
        supabase.table("results")
        .select("*")
        .eq("job_id", job_id)
        .single()
        .execute()
    )
    if not response.data:
        raise HTTPException(status_code=404, detail="Result not found")
```

**수정 코드**:
```python
@router.get("/results/{job_id}")
async def get_result(job_id: str, user: dict = Depends(get_current_user)):
    supabase = get_supabase()
    # 소유권 확인: job이 해당 유저의 것인지 검증
    job_check = supabase.table("jobs").select("user_id").eq("id", job_id).single().execute()
    if not job_check.data or job_check.data.get("user_id") != user["id"]:
        raise HTTPException(status_code=404, detail="Result not found")
    
    response = (
        supabase.table("results")
        .select("*")
        .eq("job_id", job_id)
        .single()
        .execute()
    )
    if not response.data:
        raise HTTPException(status_code=404, detail="Result not found")
```

### 변경 2: get_job() — 라인 75~

**현재 코드**:
```python
@router.get("/jobs/{job_id}")
async def get_job(job_id: str, user: dict = Depends(get_current_user)):
    supabase = get_supabase()
    response = supabase.table("jobs").select("*").eq("id", job_id).single().execute()
    if not response.data:
        raise HTTPException(status_code=404, detail="Job not found")
    job = response.data
```

**수정 코드**:
```python
@router.get("/jobs/{job_id}")
async def get_job(job_id: str, user: dict = Depends(get_current_user)):
    supabase = get_supabase()
    response = supabase.table("jobs").select("*").eq("id", job_id).eq("user_id", user["id"]).single().execute()
    if not response.data:
        raise HTTPException(status_code=404, detail="Job not found")
    job = response.data
```

**검증**:
```bash
python3 -c "import ast; ast.parse(open('backend/app/routes/jobs.py').read()); print('OK')"
```

---

## T2: 글로벌 Error Boundary (CRITICAL)

### 신규 파일: `frontend/src/components/ErrorBoundary.tsx`

```tsx
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export default class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[ErrorBoundary]', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center min-h-screen p-8 text-center">
          <p className="text-xl font-semibold text-gray-800 mb-2">문제가 발생했습니다</p>
          <p className="text-sm text-gray-500 mb-4">
            {this.state.error?.message || '예기치 않은 오류가 발생했습니다.'}
          </p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-gray-900 text-white rounded-lg text-sm hover:bg-gray-800"
          >
            새로고침
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
```

### 수정 파일: `frontend/src/main.tsx`

**현재 코드**:
```tsx
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
```

**수정 코드**:
```tsx
import App from './App.tsx'
import ErrorBoundary from './components/ErrorBoundary'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
)
```

**검증**:
```bash
cd frontend && npm run build
```

---

## T3: asyncio.gather return_exceptions (CRITICAL)

**파일**: `core/orchestrator.py`

3곳의 `asyncio.gather()` 호출에 `return_exceptions=True` 추가.

### 변경 1: 병렬① (라인 386)

**현재**: `p1_result, p2_result, p3_result = await asyncio.gather(`
**수정**: 아래와 같이 변경

```python
    # ── 병렬① : P1(STT) + P2(SCAN) + P3(EXTRACT)
    gather_results_1 = await asyncio.gather(
        _run_phase(
            "P1_STT",
            p01_stt.run(video_path, output_dir, api_key=config.soniox_api_key),
            phase_results, phase_times, phase_usages, job_id=jid,
        ),
        _run_phase(
            "P2_SCAN",
            p02_scan.run(video_path, output_dir, api_key=config.gemini_api_key, output_language=config.output_language),
            phase_results, phase_times, phase_usages, job_id=jid,
        ),
        _run_phase(
            "P3_EXTRACT",
            p03_extract.run(video_path, output_dir, config.fps),
            phase_results, phase_times, phase_usages, job_id=jid,
        ),
        return_exceptions=True,
    )
    # Exception을 None으로 변환 (이미 _run_phase에서 에러 핸들링하지만 방어적 처리)
    p1_result = gather_results_1[0] if not isinstance(gather_results_1[0], BaseException) else None
    p2_result = gather_results_1[1] if not isinstance(gather_results_1[1], BaseException) else None
    p3_result = gather_results_1[2] if not isinstance(gather_results_1[2], BaseException) else None
```

### 변경 2: 병렬② (라인 413) — 동일 패턴

```python
    gather_results_2 = await asyncio.gather(
        _run_phase("P4_CLASSIFY", ...),
        _run_phase("P_HOOK", ...),
        _run_phase("P10_SCRIPT", ...),
        return_exceptions=True,
    )
    p4_result = gather_results_2[0] if not isinstance(gather_results_2[0], BaseException) else None
    p_hook_result = gather_results_2[1] if not isinstance(gather_results_2[1], BaseException) else None
    p10_result = gather_results_2[2] if not isinstance(gather_results_2[2], BaseException) else None
```

### 변경 3: 병렬③ (라인 444) — 동일 패턴

```python
    gather_results_3 = await asyncio.gather(
        _run_phase("P7_PRODUCT", ...),
        _run_phase("P_SCENE", ...),
        return_exceptions=True,
    )
    p7_result = gather_results_3[0] if not isinstance(gather_results_3[0], BaseException) else None
    p_scene_result = gather_results_3[1] if not isinstance(gather_results_3[1], BaseException) else None
```

**주의**: _run_phase 내부에서 이미 try/except으로 None 반환하지만, gather 자체가 취소 시 CancelledError를 전파하는 것을 방어.

**검증**:
```bash
python3 -c "import ast; ast.parse(open('core/orchestrator.py').read()); print('OK')"
```

---

## T4: Soniox HTTP timeout (CRITICAL)

**파일**: `core/pipeline/p01_stt.py`

`SonioxClient` 클래스의 `transcribe()` 메서드 내 4곳의 requests 호출에 `timeout=30` 추가.

### 변경 위치 1: 파일 업로드 (라인 ~194)
```python
# 현재
resp = requests.post(
    f"{self.API_BASE}/v1/files",
    headers=self.headers,
    files={"file": f},
)
# 수정
resp = requests.post(
    f"{self.API_BASE}/v1/files",
    headers=self.headers,
    files={"file": f},
    timeout=60,  # 파일 업로드는 60초
)
```

### 변경 위치 2: 전사 생성 (라인 ~211)
```python
# 현재
resp = requests.post(
    f"{self.API_BASE}/v1/transcriptions",
    headers={**self.headers, "Content-Type": "application/json"},
    json=payload,
)
# 수정 — timeout=30 추가
resp = requests.post(
    f"{self.API_BASE}/v1/transcriptions",
    headers={**self.headers, "Content-Type": "application/json"},
    json=payload,
    timeout=30,
)
```

### 변경 위치 3: 상태 폴링 (라인 ~229)
```python
# 현재
resp = requests.get(
    f"{self.API_BASE}/v1/transcriptions/{transcription_id}",
    headers=self.headers,
)
# 수정 — timeout=30 추가
resp = requests.get(
    f"{self.API_BASE}/v1/transcriptions/{transcription_id}",
    headers=self.headers,
    timeout=30,
)
```

### 변경 위치 4: 트랜스크립트 조회 (라인 ~244)
```python
# 현재
resp = requests.get(
    f"{self.API_BASE}/v1/transcriptions/{transcription_id}/transcript",
    headers=self.headers,
)
# 수정 — timeout=30 추가
resp = requests.get(
    f"{self.API_BASE}/v1/transcriptions/{transcription_id}/transcript",
    headers=self.headers,
    timeout=30,
)
```

### _cleanup 메서드에도 추가 (라인 ~256)
```python
requests.delete(
    f"{self.API_BASE}/v1/{resource}/{rid}",
    headers=self.headers,
    timeout=10,  # 정리용은 10초
)
```

**검증**:
```bash
python3 -c "import ast; ast.parse(open('core/pipeline/p01_stt.py').read()); print('OK')"
```

---

## 전체 검증

```bash
# Python
python3 -c "import ast, pathlib; [ast.parse(p.read_text()) for p in pathlib.Path('core').rglob('*.py') if '__pycache__' not in str(p)]; [ast.parse(p.read_text()) for p in pathlib.Path('backend/app').rglob('*.py') if '__pycache__' not in str(p)]; print('OK')"

# Frontend
cd frontend && npm run build
```

## 커밋
```
R92: security hardening — ownership check, error boundary, gather safety, http timeout
```
