-- R112: library_items.job_id에 UNIQUE 인덱스 추가 (upsert on_conflict 용)
-- NULL은 제외하여 job_id 없는 수동 추가 항목은 제약 없음
CREATE UNIQUE INDEX IF NOT EXISTS idx_library_items_job_id
  ON library_items(job_id)
  WHERE job_id IS NOT NULL;
