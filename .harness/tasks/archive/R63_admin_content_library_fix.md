# R63: 어드민 콘텐츠 라이브러리 — 썸네일 수정 + 분석 결과 모달

## 목적
어드민 콘텐츠 라이브러리의 썸네일이 R2 키 값을 그대로 `<img src>`에 넣어 모두 깨져 있음.
또한 콘텐츠 클릭 시 영상+분석 결과를 모달에서 바로 확인할 수 있어야 함.

## 설계

### 문제 원인
- `admin_content_library` RPC가 `jobs.thumbnail_url`을 R2 키(예: `thumbnails/{job_id}/cover.jpg`)로 반환
- 프론트에서 이 키를 `<img src={...}>`에 바로 사용 → 깨짐
- 일반 유저용 `GET /api/jobs`에는 presigned URL 변환 로직이 있지만 어드민 RPC에는 없음

### 해결 방향
1. **백엔드 API 추가**: `GET /api/admin/content` — RPC 결과의 `thumbnail_url`과 `video_url`을 presigned URL로 변환
2. **프론트 호출 변경**: `fetchContentLibrary()` → Supabase RPC 직접 호출 대신 백엔드 API 호출
3. **모달 확장**: 클릭 시 영상 + 분석 결과 요약을 함께 표시

### 모달 레이아웃
```
┌──────────────────────────────────────────────────┐
│ [X] 영상 제목                                      │
│     사용자 · 플랫폼 · 분석일                          │
├──────────────┬───────────────────────────────────┤
│              │  📋 영상 요약                       │
│   영상 플레이어  │  한줄 요약 텍스트                    │
│   (9:16 비율)  │                                   │
│              │  🎯 훅 분석                         │
│              │  훅 강도 뱃지 + 근거 1줄               │
│              │                                   │
│              │  📊 핵심 지표                       │
│              │  시각 변화량 / 전체 점수 / 카테고리      │
│              │                                   │
│              │  💡 코칭 요약                       │
│              │  강점 2개 + 개선점 2개                 │
├──────────────┴───────────────────────────────────┤
│          [전체 리포트 보기]      [닫기]              │
└──────────────────────────────────────────────────┘
```

## 산출물

### 1. 백엔드 API (`GET /api/admin/content`)

```python
@router.get("/content")
async def admin_content_list(
    request: Request,
    category: str = "",
    platform: str = "",
    user_search: str = "",
    offset: int = 0,
    limit: int = 50,
):
```

- 어드민 권한 체크 (`_require_admin`)
- Supabase `admin_content_library` RPC 호출
- `thumbnail_url`이 `thumbnails/`로 시작하면 → `_s3().generate_presigned_url()` 변환
- `video_url`이 `uploads/`로 시작하면 → presigned URL 변환
- 변환된 결과 반환

### 2. 백엔드 API (`GET /api/admin/content/{result_id}`)

```python
@router.get("/content/{result_id}")
async def admin_content_detail(result_id: str, request: Request):
```

- 어드민 권한 체크
- `results` 테이블에서 `recipe_json` 조회
- `jobs` 테이블에서 `video_url`, `thumbnail_url` 조회
- presigned URL 변환
- 모달에 필요한 데이터 추출 후 반환:
  ```json
  {
    "video_url": "presigned...",
    "summary": "한줄 요약",
    "hook": { "strength": "강력", "reason": "..." },
    "dynamics_score": 46,
    "overall_score": 72,
    "category": "뷰티",
    "platform": "tiktok",
    "coaching": {
      "strengths": ["...", "..."],
      "improvements": ["...", "..."]
    }
  }
  ```
- `recipe_json` 경로:
  - 요약: `recipe_json.summary.one_liner` 또는 `recipe_json.summary.overview`
  - 훅: `recipe_json.engagement.retention.hook_strength`, `hook_reason`
  - 시각 변화량: `recipe_json.visual.dynamics_curve` 첫 3초 평균 또는 `recipe_json.visual.attention_curve`
  - 코칭: `recipe_json.evaluation.improvements[]`, `recipe_json.evaluation.strengths[]`
  - 점수: `recipe_json.evaluation.overall_score`

### 3. 프론트엔드 수정

#### `frontend/src/lib/admin.ts`
- `fetchContentLibrary()` → `GET /api/admin/content` 호출로 변경
- `fetchContentDetail(resultId)` 함수 신규 추가 → `GET /api/admin/content/{result_id}`

#### `frontend/src/pages/admin/AdminContentPage.tsx`
- 썸네일: 백엔드가 presigned URL을 반환하므로 그대로 사용
- 모달 개선:
  - 클릭 시 `fetchContentDetail(result_id)` 호출
  - 영상(좌) + 분석 결과 요약(우) 2컬럼 레이아웃
  - 모바일: 세로 스택 (영상 위, 분석 아래)
  - "전체 리포트 보기" 버튼 유지

## 수용 기준 (Acceptance Criteria)

### 자동 검증 가능 (check-acceptance.sh)
- [ ] `npm run build` 통과 (프론트엔드)
- [ ] Python syntax 통과 (`python -m py_compile backend/app/routes/admin_api.py`)
- [ ] `grep -r "supabase.rpc.*admin_content_library" frontend/src/` 결과 0건 (RPC 직접 호출 제거됨)
- [ ] `grep -r "thumbnail_url" frontend/src/pages/admin/AdminContentPage.tsx` 결과에서 presigned URL이 아닌 R2 키를 직접 사용하는 코드 없음
- [ ] `grep "admin/content" backend/app/routes/admin_api.py` — 엔드포인트 존재

### AI 리뷰 검증 (ai-review.sh)
- [ ] presigned URL 만료 시간이 1시간(3600초) 이상
- [ ] 어드민 권한 체크 (`_require_admin`) 누락 없음
- [ ] recipe_json 필드 접근 시 KeyError/NoneType 방어 코딩 (`.get()` 사용)
- [ ] 하드코딩된 시크릿 없음
- [ ] 기존 API 응답 형식 변경 없음 (다른 어드민 API 영향 없음)

### 파괴 테스트 (ai-break.sh)
- [ ] recipe_json이 null인 결과에 대해 모달이 크래시하지 않음
- [ ] thumbnail_url이 null인 항목도 테이블에 정상 렌더링
- [ ] video_url이 null인 항목도 모달에서 적절한 폴백 표시
- [ ] 50건 이상 목록에서 presigned URL 생성 성능 이슈 없음 (S3 배치 아님, 순차 호출이므로 50건 기준 2초 이내)

## 파일 목록

| 파일 | 신규/수정 | 설명 |
|------|----------|------|
| `backend/app/routes/admin_api.py` | 수정 | `GET /content`, `GET /content/{result_id}` 추가 |
| `frontend/src/lib/admin.ts` | 수정 | `fetchContentLibrary` → 백엔드 API 호출, `fetchContentDetail` 추가 |
| `frontend/src/pages/admin/AdminContentPage.tsx` | 수정 | 모달 UI 개선 (2컬럼 영상+분석) |

## 비고
- `_s3()` 헬퍼는 `backend/app/routes/jobs.py`에 이미 존재 → 공통 유틸로 추출하거나 admin_api.py에서 동일하게 import
- R2 설정값은 `app.config`에서 가져옴 (`R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_ENDPOINT`)
- `recipe_json`의 실제 구조는 분석 파이프라인 버전에 따라 다를 수 있으므로 모든 필드 접근에 `.get()` 필수
- 필터 API (`fetchContentFilters`)는 RPC 유지 (단순 distinct 쿼리, presigned 불필요)
