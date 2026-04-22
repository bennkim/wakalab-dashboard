-- 크로스 분석 진행 상태 표시용 progress 컬럼 추가
ALTER TABLE compare_jobs ADD COLUMN IF NOT EXISTS progress jsonb;
