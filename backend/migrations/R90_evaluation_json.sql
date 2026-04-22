-- R90: evaluation 전체 JSON을 analysis_summary에 저장
ALTER TABLE analysis_summary
ADD COLUMN IF NOT EXISTS evaluation_json JSONB DEFAULT NULL;

COMMENT ON COLUMN analysis_summary.evaluation_json IS 'P13 evaluation 전체 JSON (summary, strengths, improvements, block_evaluations, core_persuasion, positioning)';
