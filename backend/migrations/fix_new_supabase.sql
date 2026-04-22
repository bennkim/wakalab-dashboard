-- ============================================================
-- WakaLab: 새 Supabase 스키마 패치
-- 생성일: 2026-03-28
-- 용도: 기존 테이블 스키마 차이 보정 + 누락 테이블 생성
-- 실행: Supabase SQL Editor에서 전체 실행
-- ============================================================
-- ⚠️ 새 Supabase에 이미 테이블들이 있지만 컬럼 구조가 다름
-- 이 스크립트는 ALTER TABLE로 누락 컬럼 추가 + 누락 테이블 CREATE

-- ── 0. Extensions ─────────────────────────────────────────────
CREATE EXTENSION IF NOT EXISTS vector;


-- ============================================================
-- PART A: 기존 테이블 컬럼 패치 (ALTER TABLE)
-- ============================================================

-- ── 1. user_profiles 패치 ─────────────────────────────────────
-- 현재: id, display_name, avatar_url, company, job_title, plan,
--       preferred_language, onboarding_completed, extra_info_completed,
--       created_at, updated_at, role, quota_used, subscription_expires_at
-- 누락: user_id, name, job_role, company_type, categories, acquisition_channel,
--       onboarding_completed_at, company_name, monthly_video_count, team_size,
--       interested_features, extra_info_completed_at, extra_info_shown_count,
--       last_radar_visit

-- 핵심 문제: 백엔드는 user_id를 PK로 쓰는데, 새 DB는 id를 PK로 사용
-- 해결: user_id 컬럼 추가 + 기존 id 값으로 복사 + 백엔드 호환

-- user_id 컬럼 추가 (백엔드 호환)
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS user_id uuid;

-- 기존 데이터: id 값을 user_id에 복사
UPDATE user_profiles SET user_id = id WHERE user_id IS NULL;

-- user_id에 unique index 추가 (백엔드에서 .eq("user_id", ...) 사용)
CREATE UNIQUE INDEX IF NOT EXISTS idx_user_profiles_user_id ON user_profiles(user_id);

-- 온보딩 관련 누락 컬럼
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS name text;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS job_role text;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS company_type text;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS categories text[];
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS acquisition_channel text;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS onboarding_completed_at timestamptz;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS company_name text;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS monthly_video_count text;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS team_size text;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS interested_features text[];
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS extra_info_completed_at timestamptz;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS extra_info_shown_count integer DEFAULT 0;
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS last_radar_visit timestamptz;

-- RLS: user_id 기반 정책 추가 (백엔드 호환)
DO $$ BEGIN
  CREATE POLICY "Users can read own profile by user_id"
    ON user_profiles FOR SELECT TO authenticated
    USING (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Users can insert own profile by user_id"
    ON user_profiles FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Users can update own profile by user_id"
    ON user_profiles FOR UPDATE TO authenticated
    USING (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- service_role도 full access 필요 (백엔드에서 service key 사용)
DO $$ BEGIN
  CREATE POLICY "Service role full access user_profiles"
    ON user_profiles FOR ALL TO service_role
    USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ── 2. results 패치 ──────────────────────────────────────────
ALTER TABLE results ADD COLUMN IF NOT EXISTS thumbnails_json jsonb;


-- ── 3. visitor_sessions 패치 ──────────────────────────────────
-- 현재: id, visitor_id, user_agent, referrer, utm_source/medium/campaign,
--       landing_page, created_at
-- 누락: user_id, country, city, device_type, os, browser, screen_*,
--       language, started_at, ended_at, duration_sec, page_count,
--       event_count, analyzed, compared

ALTER TABLE visitor_sessions ADD COLUMN IF NOT EXISTS user_id uuid;
ALTER TABLE visitor_sessions ADD COLUMN IF NOT EXISTS country text;
ALTER TABLE visitor_sessions ADD COLUMN IF NOT EXISTS city text;
ALTER TABLE visitor_sessions ADD COLUMN IF NOT EXISTS device_type text;
ALTER TABLE visitor_sessions ADD COLUMN IF NOT EXISTS os text;
ALTER TABLE visitor_sessions ADD COLUMN IF NOT EXISTS browser text;
ALTER TABLE visitor_sessions ADD COLUMN IF NOT EXISTS screen_width int;
ALTER TABLE visitor_sessions ADD COLUMN IF NOT EXISTS screen_height int;
ALTER TABLE visitor_sessions ADD COLUMN IF NOT EXISTS language text;
ALTER TABLE visitor_sessions ADD COLUMN IF NOT EXISTS started_at timestamptz DEFAULT now();
ALTER TABLE visitor_sessions ADD COLUMN IF NOT EXISTS ended_at timestamptz;
ALTER TABLE visitor_sessions ADD COLUMN IF NOT EXISTS duration_sec int;
ALTER TABLE visitor_sessions ADD COLUMN IF NOT EXISTS page_count int DEFAULT 0;
ALTER TABLE visitor_sessions ADD COLUMN IF NOT EXISTS event_count int DEFAULT 0;
ALTER TABLE visitor_sessions ADD COLUMN IF NOT EXISTS analyzed boolean DEFAULT false;
ALTER TABLE visitor_sessions ADD COLUMN IF NOT EXISTS compared boolean DEFAULT false;

-- visitor_sessions RLS 보완: SELECT 정책 (anon + authenticated)
DO $$ BEGIN
  CREATE POLICY vs_select_anon ON visitor_sessions FOR SELECT TO anon USING (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY vs_insert_auth ON visitor_sessions FOR INSERT TO authenticated WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY vs_select_auth ON visitor_sessions FOR SELECT TO authenticated USING (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY vs_update_auth ON visitor_sessions FOR UPDATE TO authenticated USING (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY vs_update_anon ON visitor_sessions FOR UPDATE TO anon USING (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- visitor_events: authenticated INSERT 정책
DO $$ BEGIN
  CREATE POLICY ve_insert_auth ON visitor_events FOR INSERT TO authenticated WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ── 4. radar_reels 패치 ──────────────────────────────────────
-- 누락: source, category, channel_name, channel_followers, search_query,
--       play_count, is_spike, created_at
ALTER TABLE radar_reels ADD COLUMN IF NOT EXISTS source text DEFAULT 'channel';
ALTER TABLE radar_reels ADD COLUMN IF NOT EXISTS category text;
ALTER TABLE radar_reels ADD COLUMN IF NOT EXISTS channel_name text;
ALTER TABLE radar_reels ADD COLUMN IF NOT EXISTS channel_followers int;
ALTER TABLE radar_reels ADD COLUMN IF NOT EXISTS search_query text;
ALTER TABLE radar_reels ADD COLUMN IF NOT EXISTS play_count integer;
ALTER TABLE radar_reels ADD COLUMN IF NOT EXISTS is_spike boolean DEFAULT false;
ALTER TABLE radar_reels ADD COLUMN IF NOT EXISTS created_at timestamptz DEFAULT now();

-- channel_id nullable (트렌드/검색용)
ALTER TABLE radar_reels ALTER COLUMN channel_id DROP NOT NULL;

CREATE INDEX IF NOT EXISTS idx_radar_reels_source ON radar_reels(source);
CREATE INDEX IF NOT EXISTS idx_radar_reels_category ON radar_reels(category);
CREATE INDEX IF NOT EXISTS idx_radar_reels_search_query ON radar_reels(search_query);

-- radar_reels RLS 보완
DO $$ BEGIN
  CREATE POLICY "radar_reels_select" ON radar_reels FOR SELECT
    TO authenticated
    USING (
      source IN ('trending', 'search')
      OR channel_id IN (SELECT id FROM radar_channels WHERE user_id = auth.uid())
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role full access on radar_reels" ON radar_reels FOR ALL
    TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Users can insert reels" ON radar_reels FOR INSERT
    TO authenticated WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Users can update own reels" ON radar_reels FOR UPDATE
    TO authenticated
    USING (
      source IN ('trending', 'search')
      OR channel_id IN (SELECT id FROM radar_channels WHERE user_id = auth.uid())
    );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ── 5. contact_inquiries 패치 ─────────────────────────────────
ALTER TABLE contact_inquiries ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'new';


-- ============================================================
-- PART B: 누락 테이블 생성
-- ============================================================

-- ── 6. compare_jobs ───────────────────────────────────────────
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
  completed_at timestamptz,
  language text DEFAULT 'ko',
  cross_analysis_json jsonb,
  mode text,
  target_job_id uuid
);

ALTER TABLE compare_jobs ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users own compare_jobs"
    ON compare_jobs FOR ALL USING (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role full access compare_jobs"
    ON compare_jobs FOR ALL TO service_role
    USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ── 7. guide_jobs ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS guide_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id),
  status text NOT NULL DEFAULT 'queued',
  result_id text NOT NULL,
  result jsonb,
  error_message text,
  created_at timestamptz DEFAULT now(),
  started_at timestamptz,
  completed_at timestamptz,
  language text DEFAULT 'ko'
);

ALTER TABLE guide_jobs ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users own guide_jobs"
    ON guide_jobs FOR ALL USING (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role full access guide_jobs"
    ON guide_jobs FOR ALL TO service_role
    USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ── 8. user_activity_logs ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS user_activity_logs (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  metadata jsonb DEFAULT '{}',
  result_id text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE user_activity_logs ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users can insert own logs"
    ON user_activity_logs FOR INSERT TO authenticated
    WITH CHECK (auth.uid() = user_id OR user_id IS NULL);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Users can read own logs"
    ON user_activity_logs FOR SELECT TO authenticated
    USING (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role full access user_activity_logs"
    ON user_activity_logs FOR ALL TO service_role
    USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_user_activity_logs_action ON user_activity_logs(action);
CREATE INDEX IF NOT EXISTS idx_user_activity_logs_result ON user_activity_logs(result_id);


-- ── 9. comparison_reports ─────────────────────────────────────
CREATE TABLE IF NOT EXISTS comparison_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID,
  scenario TEXT NOT NULL CHECK (scenario IN ('A', 'B')),
  base_result_id UUID,
  result_ids UUID[] NOT NULL,
  claim_matching JSONB,
  coaching JSONB,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_comparison_reports_user ON comparison_reports(user_id);
CREATE INDEX IF NOT EXISTS idx_comparison_reports_created ON comparison_reports(created_at DESC);

ALTER TABLE comparison_reports ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users can read own comparison_reports"
    ON comparison_reports FOR SELECT USING (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Users can insert own comparison_reports"
    ON comparison_reports FOR INSERT WITH CHECK (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role full access on comparison_reports"
    ON comparison_reports FOR ALL TO service_role
    USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ── 10. analysis_summary ──────────────────────────────────────
CREATE TABLE IF NOT EXISTS analysis_summary (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  result_id UUID,
  job_id UUID,
  user_id UUID,
  category TEXT,
  sub_category TEXT,
  platform TEXT,
  duration_sec FLOAT,
  product_name TEXT,
  product_brand TEXT,
  block_count INT,
  block_pattern TEXT,
  hook_sub TEXT,
  hook_strength TEXT,
  primary_appeal TEXT,
  claim_count INT,
  strategy_types TEXT[],
  dominant_style TEXT,
  style_distribution JSONB,
  core_persuasion TEXT,
  has_face BOOLEAN,
  face_exposure_pct INT,
  product_exposure_pct INT,
  created_at TIMESTAMPTZ DEFAULT now(),
  embedding vector(3072),
  search_text_raw TEXT,
  search_tsv tsvector GENERATED ALWAYS AS (to_tsvector('simple', coalesce(search_text_raw, ''))) STORED
);

CREATE INDEX IF NOT EXISTS idx_as_category ON analysis_summary(category);
CREATE INDEX IF NOT EXISTS idx_as_platform ON analysis_summary(platform);
CREATE INDEX IF NOT EXISTS idx_as_search_tsv ON analysis_summary USING gin(search_tsv);

ALTER TABLE analysis_summary ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY as_service ON analysis_summary FOR ALL TO service_role USING (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ============================================================
-- PART C: RLS 보완 (기존 테이블)
-- ============================================================

-- jobs: service_role full access 확보
DO $$ BEGIN
  CREATE POLICY "Service role full access jobs" ON jobs
    FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- results: service_role full access 확보
DO $$ BEGIN
  CREATE POLICY "Service role full access results" ON results
    FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- user_quotas: service_role full access 확보
DO $$ BEGIN
  CREATE POLICY "Service role full access user_quotas" ON user_quotas
    FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- pipeline_logs: service_role full access
DO $$ BEGIN
  CREATE POLICY "Service role full access pipeline_logs" ON pipeline_logs
    FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- content_dna: service_role full access
DO $$ BEGIN
  CREATE POLICY "Service role full access content_dna" ON content_dna
    FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- analysis_scenes/blocks/claims: service_role full access
DO $$ BEGIN
  CREATE POLICY "Service role full access analysis_scenes" ON analysis_scenes
    FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role full access analysis_blocks" ON analysis_blocks
    FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role full access analysis_claims" ON analysis_claims
    FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- library_items: service_role + user RLS
DO $$ BEGIN
  CREATE POLICY "Service role full access library_items" ON library_items
    FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- brands/channels: service_role
DO $$ BEGIN
  CREATE POLICY "Service role full access brands" ON brands
    FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role full access channels" ON channels
    FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- radar_channels: service_role
DO $$ BEGIN
  CREATE POLICY "Service role full access radar_channels" ON radar_channels
    FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- contact_inquiries: service_role
DO $$ BEGIN
  CREATE POLICY "Service role full access contact_inquiries" ON contact_inquiries
    FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- waitlist: service_role
DO $$ BEGIN
  CREATE POLICY "Service role full access waitlist" ON waitlist
    FOR ALL TO service_role USING (true) WITH CHECK (true);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ============================================================
-- PART D: Admin RPC 함수
-- ============================================================

CREATE OR REPLACE FUNCTION admin_count_signups(start_date timestamptz)
RETURNS bigint LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT COUNT(*) FROM auth.users WHERE created_at >= start_date;
$$;

CREATE OR REPLACE FUNCTION admin_count_active_users(start_date timestamptz)
RETURNS bigint LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT COUNT(DISTINCT user_id) FROM user_activity_logs WHERE created_at >= start_date;
$$;

CREATE OR REPLACE FUNCTION admin_daily_signups(start_date timestamptz)
RETURNS TABLE(day timestamptz, count bigint) LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT date_trunc('day', created_at) as day, COUNT(*)
  FROM auth.users WHERE created_at >= start_date
  GROUP BY day ORDER BY day;
$$;

CREATE OR REPLACE FUNCTION admin_daily_completed_jobs(start_date timestamptz)
RETURNS TABLE(day timestamptz, count bigint) LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT date_trunc('day', completed_at) as day, COUNT(*)
  FROM jobs WHERE status = 'completed' AND completed_at >= start_date AND deleted_at IS NULL
  GROUP BY day ORDER BY day;
$$;

CREATE OR REPLACE FUNCTION admin_daily_active_users(start_date timestamptz)
RETURNS TABLE(day timestamptz, dau bigint) LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT date_trunc('day', created_at) as day, COUNT(DISTINCT user_id) as dau
  FROM user_activity_logs WHERE created_at >= start_date
  GROUP BY day ORDER BY day;
$$;

CREATE OR REPLACE FUNCTION admin_pipeline_cost_sum(start_date timestamptz)
RETURNS numeric LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT COALESCE(SUM(cost_usd), 0) FROM pipeline_logs WHERE status = 'success' AND created_at >= start_date;
$$;

CREATE OR REPLACE FUNCTION admin_pipeline_cost_avg()
RETURNS numeric LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT COALESCE(
    (SELECT SUM(cost_usd) FROM pipeline_logs WHERE status = 'success') /
    NULLIF((SELECT COUNT(DISTINCT result_id) FROM pipeline_logs WHERE status = 'success'), 0), 0);
$$;

CREATE OR REPLACE FUNCTION admin_phase_success_rates(start_date timestamptz)
RETURNS TABLE(phase_name text, total bigint, success bigint, fail bigint, retry bigint, success_rate numeric)
LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT phase_name, COUNT(*) as total,
    COUNT(*) FILTER (WHERE status = 'success') as success,
    COUNT(*) FILTER (WHERE status = 'fail') as fail,
    COUNT(*) FILTER (WHERE status = 'retry') as retry,
    ROUND(100.0 * COUNT(*) FILTER (WHERE status = 'success') / NULLIF(COUNT(*), 0), 1) as success_rate
  FROM pipeline_logs WHERE created_at >= start_date
  GROUP BY phase_name ORDER BY phase_name;
$$;

CREATE OR REPLACE FUNCTION admin_avg_analysis_time(start_date timestamptz)
RETURNS TABLE(day timestamptz, avg_seconds numeric) LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT date_trunc('day', j.completed_at) as day,
    AVG(EXTRACT(EPOCH FROM (j.completed_at - j.created_at))) as avg_seconds
  FROM jobs j WHERE j.status = 'completed' AND j.completed_at >= start_date AND j.deleted_at IS NULL
  GROUP BY day ORDER BY day;
$$;

CREATE OR REPLACE FUNCTION admin_list_users(
  search_email text DEFAULT '', filter_plan text DEFAULT '',
  filter_pro_interest boolean DEFAULT false,
  page_offset int DEFAULT 0, page_limit int DEFAULT 50
)
RETURNS TABLE(
  user_id uuid, email text, signup_date timestamptz, last_active timestamptz,
  analyze_count bigint, compare_count bigint, plan text, pro_interest boolean
) LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT u.id, u.email::text, u.created_at,
    MAX(al.created_at),
    COUNT(*) FILTER (WHERE al.action = 'analyze_complete'),
    COUNT(*) FILTER (WHERE al.action = 'compare_start'),
    COALESCE(uq.plan, 'free'),
    BOOL_OR(al.action = 'pro_interest')
  FROM auth.users u
  LEFT JOIN user_activity_logs al ON u.id = al.user_id
  LEFT JOIN user_quotas uq ON u.id = uq.user_id
  WHERE (search_email = '' OR u.email ILIKE '%' || search_email || '%')
    AND (filter_plan = '' OR COALESCE(uq.plan, 'free') = filter_plan)
  GROUP BY u.id, u.email, u.created_at, uq.plan
  HAVING (NOT filter_pro_interest OR BOOL_OR(al.action = 'pro_interest'))
  ORDER BY u.created_at DESC LIMIT page_limit OFFSET page_offset;
$$;

CREATE OR REPLACE FUNCTION admin_user_results(target_user_id uuid)
RETURNS TABLE(
  result_id uuid, job_id uuid, video_name text, thumbnail_url text, platform text, created_at timestamptz
) LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT r.id, j.id, j.video_name, j.thumbnail_url, NULL::text, j.created_at
  FROM jobs j JOIN results r ON r.job_id = j.id
  WHERE j.user_id = target_user_id AND j.deleted_at IS NULL
  ORDER BY j.created_at DESC LIMIT 20;
$$;

DROP FUNCTION IF EXISTS admin_content_library(text, text, text, int, int);
CREATE OR REPLACE FUNCTION admin_content_library(
  filter_category text DEFAULT '', filter_platform text DEFAULT '',
  search_user text DEFAULT '', page_offset int DEFAULT 0, page_limit int DEFAULT 50
)
RETURNS TABLE(
  result_id uuid, job_id uuid, video_name text, thumbnail_url text, video_url text,
  user_email text, user_id uuid, platform text, category text, created_at timestamptz
) LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT r.id, j.id, j.video_name, j.thumbnail_url, j.video_url,
    u.email::text, j.user_id, COALESCE(cd.platform, NULL), COALESCE(cd.category, NULL), j.created_at
  FROM jobs j JOIN results r ON r.job_id = j.id
  JOIN auth.users u ON u.id = j.user_id
  LEFT JOIN content_dna cd ON cd.result_id = r.id
  WHERE j.deleted_at IS NULL AND j.status = 'completed'
    AND (filter_category = '' OR cd.category = filter_category)
    AND (filter_platform = '' OR cd.platform = filter_platform)
    AND (search_user = '' OR u.email ILIKE '%' || search_user || '%')
  ORDER BY j.created_at DESC LIMIT page_limit OFFSET page_offset;
$$;

CREATE OR REPLACE FUNCTION admin_content_categories()
RETURNS SETOF text LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT DISTINCT category FROM content_dna WHERE category IS NOT NULL ORDER BY category;
$$;

CREATE OR REPLACE FUNCTION admin_content_platforms()
RETURNS SETOF text LANGUAGE sql SECURITY DEFINER STABLE AS $$
  SELECT DISTINCT platform FROM content_dna WHERE platform IS NOT NULL ORDER BY platform;
$$;

-- Grant execute
GRANT EXECUTE ON FUNCTION admin_count_signups TO authenticated;
GRANT EXECUTE ON FUNCTION admin_count_active_users TO authenticated;
GRANT EXECUTE ON FUNCTION admin_daily_signups TO authenticated;
GRANT EXECUTE ON FUNCTION admin_daily_completed_jobs TO authenticated;
GRANT EXECUTE ON FUNCTION admin_daily_active_users TO authenticated;
GRANT EXECUTE ON FUNCTION admin_pipeline_cost_sum TO authenticated;
GRANT EXECUTE ON FUNCTION admin_pipeline_cost_avg TO authenticated;
GRANT EXECUTE ON FUNCTION admin_phase_success_rates TO authenticated;
GRANT EXECUTE ON FUNCTION admin_avg_analysis_time TO authenticated;
GRANT EXECUTE ON FUNCTION admin_list_users TO authenticated;
GRANT EXECUTE ON FUNCTION admin_user_results TO authenticated;
GRANT EXECUTE ON FUNCTION admin_content_library TO authenticated;
GRANT EXECUTE ON FUNCTION admin_content_categories TO authenticated;
GRANT EXECUTE ON FUNCTION admin_content_platforms TO authenticated;


-- ============================================================
-- ✅ 완료!
-- PART A: 기존 5개 테이블 컬럼 패치 (user_profiles, results,
--         visitor_sessions, radar_reels, contact_inquiries)
-- PART B: 누락 5개 테이블 생성 (compare_jobs, guide_jobs,
--         user_activity_logs, comparison_reports, analysis_summary)
-- PART C: 전체 테이블 RLS service_role 정책 보완
-- PART D: Admin RPC 함수 14개
-- ============================================================
