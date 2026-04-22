# R112: 라이브러리 안정화 — Worker 자동 upsert + presigned URL

## 목표
분석 완료 시 Worker가 library_items에 자동 upsert → 프론트는 library_items만 조회.
서비스 레벨에서 안정적인 단일 소스 구조.

## 수정 파일 3개

### 1. `backend/app/worker.py` — 분석 완료 시 library_items 자동 upsert

분석 완료(status='completed') 시점에 library_items에 upsert.
현재 worker.py에서 `_update_job(job_id, status="completed")` 호출하는 부분 근처.

upsert 데이터:
```python
{
    "user_id": job_user_id,
    "job_id": job_id,
    "platform": recipe_json.get("meta", {}).get("platform", "instagram"),
    "source": "analysis",
    "title": recipe_json.get("product", {}).get("name") or recipe_json.get("identity", {}).get("name") or "분석 결과",
    "thumbnail_url": job.get("thumbnail_url", ""),  # R2 key (presigned은 조회 시 생성)
    "original_url": job.get("source_url", ""),
    "video_url": job.get("video_url", ""),
    "tags": [recipe_json.get("identity", {}).get("category_ko", "")] if recipe_json.get("identity", {}).get("category_ko") else [],
}
```

upsert 조건: `job_id` 기준 (중복 방지)
```python
_supabase().table("library_items").upsert(row, on_conflict="job_id").execute()
```

⚠️ library_items 테이블에 `job_id`에 UNIQUE 제약이 없으면 추가 필요:
```sql
CREATE UNIQUE INDEX IF NOT EXISTS idx_library_items_job_id ON library_items(job_id) WHERE job_id IS NOT NULL;
```

### 2. `backend/app/routes/library.py` — list에서 thumbnail presigned URL 생성

현재 list_items()는 library_items를 그대로 반환.
jobs.py의 list_jobs()처럼 thumbnail_url이 R2 key면 presigned URL로 변환.

list_items() 함수 마지막에 추가:
```python
items = resp.data
s3 = None
for item in items:
    thumb = item.get("thumbnail_url")
    if thumb and thumb.startswith("thumbnails/"):
        try:
            if s3 is None:
                s3 = _s3()
            item["thumbnail_url"] = s3.generate_presigned_url(
                "get_object",
                Params={"Bucket": R2_BUCKET_NAME, "Key": thumb},
                ExpiresIn=3600,
            )
        except Exception as e:
            logger.warning(f"Failed presigned URL for library thumbnail: {e}")
return {"items": items, "total": resp.count or 0}
```

필요한 import 추가:
```python
from app.config import R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_ENDPOINT
import boto3
from botocore.config import Config as BotoConfig
import logging
logger = logging.getLogger(__name__)

def _s3():
    return boto3.client(
        "s3", endpoint_url=R2_ENDPOINT,
        aws_access_key_id=R2_ACCESS_KEY_ID,
        aws_secret_access_key=R2_SECRET_ACCESS_KEY,
        config=BotoConfig(signature_version="s3v4"),
        region_name="auto",
    )
```

### 3. `frontend/src/pages/LibraryPage.tsx` — R111 롤백 + 기존 library_items 기반 복원

R111에서 jobs 기반으로 바꾼 것을 library_items 기반으로 되돌림.
단, 아래 개선은 유지:
- 메뉴 이름 "분석 이력" 유지
- 빈 상태 안내 문구 개선
- ReportPage addLibraryItem 제거 유지 (worker가 자동으로 넣으니까)

git checkout HEAD~1 -- frontend/src/pages/LibraryPage.tsx 로 R111 이전 상태 복원 후,
아래 수정만 적용:
- source 탭에서 "분석" 대신 "analysis" 키도 인식하도록
  ```ts
  // SOURCE_OPTIONS에서 hack → analysis 포함
  { value: 'analysis', label: t('menu.hack', '분석') },
  ```
- 빈 상태: "아직 분석한 영상이 없습니다. 영상을 분석하면 자동으로 여기에 표시됩니다."

## 완료 기준
- [ ] 분석 완료 시 library_items에 자동 upsert (썸네일, 제목, 카테고리)
- [ ] 중복 insert 방지 (job_id upsert)
- [ ] 라이브러리 목록에서 썸네일 presigned URL 정상 표시
- [ ] 기존 즐겨찾기/태그/메모 기능 유지
- [ ] pnpm build 성공
- [ ] Python syntax 검증 성공

## 주의사항
- library_items에 job_id UNIQUE 인덱스 필요 (migration SQL 생성할 것)
- _s3() 함수를 library.py에 추가하거나 storage.py에서 import
- worker.py의 upsert는 try/except로 감싸서 실패해도 분석 결과에 영향 없도록
