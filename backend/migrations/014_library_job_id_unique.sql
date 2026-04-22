-- R112: library_items.job_id에 UNIQUE 인덱스 추가 (upsert용)
-- job_id가 NULL인 행은 제외 (수동 추가 등)
CREATE UNIQUE INDEX IF NOT EXISTS idx_library_items_job_id_unique 
ON library_items(job_id) WHERE job_id IS NOT NULL;
