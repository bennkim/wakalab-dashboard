-- R58: Visitor tracking + analysis summary tables

-- ── visitor_sessions ──
CREATE TABLE IF NOT EXISTS visitor_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visitor_id TEXT NOT NULL,
  user_id UUID,
  country TEXT,
  city TEXT,
  device_type TEXT,
  os TEXT,
  browser TEXT,
  screen_width INT,
  screen_height INT,
  language TEXT,
  referrer TEXT,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  landing_page TEXT,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  duration_sec INT,
  page_count INT DEFAULT 0,
  event_count INT DEFAULT 0,
  analyzed BOOLEAN DEFAULT FALSE,
  compared BOOLEAN DEFAULT FALSE
);
CREATE INDEX IF NOT EXISTS idx_vs_started ON visitor_sessions(started_at);
CREATE INDEX IF NOT EXISTS idx_vs_visitor ON visitor_sessions(visitor_id);

-- ── visitor_events ──
CREATE TABLE IF NOT EXISTS visitor_events (
  id BIGSERIAL PRIMARY KEY,
  session_id UUID NOT NULL REFERENCES visitor_sessions(id),
  event_type TEXT NOT NULL,
  page TEXT,
  element TEXT,
  metadata JSONB DEFAULT '{}',
  scroll_depth INT,
  time_on_page_sec INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_ve_session ON visitor_events(session_id);
CREATE INDEX IF NOT EXISTS idx_ve_type ON visitor_events(event_type);
CREATE INDEX IF NOT EXISTS idx_ve_created ON visitor_events(created_at);

-- ── analysis_summary ──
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
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_as_category ON analysis_summary(category);
CREATE INDEX IF NOT EXISTS idx_as_platform ON analysis_summary(platform);

-- ── RLS ──
ALTER TABLE visitor_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE visitor_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE analysis_summary ENABLE ROW LEVEL SECURITY;

-- visitor_sessions: anon insert only, service_role full access
CREATE POLICY vs_insert ON visitor_sessions FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY vs_service ON visitor_sessions FOR ALL TO service_role USING (true);

-- visitor_events: anon insert only, service_role full access
CREATE POLICY ve_insert ON visitor_events FOR INSERT TO anon WITH CHECK (true);
CREATE POLICY ve_service ON visitor_events FOR ALL TO service_role USING (true);

-- analysis_summary: service_role only
CREATE POLICY as_service ON analysis_summary FOR ALL TO service_role USING (true);
