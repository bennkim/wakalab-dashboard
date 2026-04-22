-- 비교 분석 job 테이블
CREATE TABLE IF NOT EXISTS compare_jobs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid REFERENCES auth.users(id),
    status text NOT NULL DEFAULT 'queued',
    result_ids text[] NOT NULL,
    scenario text NOT NULL DEFAULT 'B',
    base_result_id text,
    result jsonb,
    error_message text,
    created_at timestamptz DEFAULT now(),
    started_at timestamptz,
    completed_at timestamptz
);

-- 제작가이드 job 테이블
CREATE TABLE IF NOT EXISTS guide_jobs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid REFERENCES auth.users(id),
    status text NOT NULL DEFAULT 'queued',
    result_id text NOT NULL,
    result jsonb,
    error_message text,
    created_at timestamptz DEFAULT now(),
    started_at timestamptz,
    completed_at timestamptz
);

-- RLS
ALTER TABLE compare_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users own compare_jobs" ON compare_jobs FOR ALL USING (auth.uid() = user_id);

ALTER TABLE guide_jobs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users own guide_jobs" ON guide_jobs FOR ALL USING (auth.uid() = user_id);
