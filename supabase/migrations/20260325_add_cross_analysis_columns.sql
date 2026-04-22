ALTER TABLE compare_jobs ADD COLUMN IF NOT EXISTS cross_analysis_json jsonb;
ALTER TABLE compare_jobs ADD COLUMN IF NOT EXISTS mode text;
ALTER TABLE compare_jobs ADD COLUMN IF NOT EXISTS target_job_id uuid;
