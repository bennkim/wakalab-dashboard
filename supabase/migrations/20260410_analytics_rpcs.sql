-- ============================================================
-- Analytics RPC functions for Admin Data Driven tab
-- ============================================================

-- 1. 퍼널 분석: 이벤트 스텝별 유니크/토탈 카운트
-- 사용: SELECT * FROM admin_funnel_analysis(ARRAY['cta_click','analyze_start','analyze_complete'], '2026-04-01', '2026-04-10')
CREATE OR REPLACE FUNCTION admin_funnel_analysis(
  step_events TEXT[],
  date_from DATE DEFAULT CURRENT_DATE - 30,
  date_to DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE (
  step_index INT,
  event_type TEXT,
  unique_count BIGINT,
  total_count BIGINT
)
LANGUAGE sql SECURITY DEFINER AS $$
  WITH numbered AS (
    SELECT unnest(step_events) AS evt, generate_subscripts(step_events, 1) AS idx
  )
  SELECT
    n.idx AS step_index,
    n.evt AS event_type,
    COUNT(DISTINCT vs.visitor_id) AS unique_count,
    COUNT(*) AS total_count
  FROM numbered n
  JOIN visitor_events ve ON ve.event_type = n.evt
  JOIN visitor_sessions vs ON vs.id = ve.session_id
  WHERE ve.created_at >= date_from
    AND ve.created_at < date_to + 1
  GROUP BY n.idx, n.evt
  ORDER BY n.idx;
$$;

-- 2. 리텐션 분석: 코호트별 재방문율
-- period: 'day' 또는 'week'
CREATE OR REPLACE FUNCTION admin_retention_analysis(
  period TEXT DEFAULT 'day',
  cohort_from DATE DEFAULT CURRENT_DATE - 30,
  cohort_to DATE DEFAULT CURRENT_DATE,
  max_periods INT DEFAULT 14
)
RETURNS TABLE (
  cohort_date DATE,
  cohort_size BIGINT,
  period_offset INT,
  retained_count BIGINT
)
LANGUAGE sql SECURITY DEFINER AS $$
  WITH cohorts AS (
    SELECT
      visitor_id,
      CASE WHEN period = 'week'
        THEN DATE_TRUNC('week', MIN(started_at))::DATE
        ELSE MIN(started_at)::DATE
      END AS cohort_date
    FROM visitor_sessions
    WHERE started_at >= cohort_from
      AND started_at < cohort_to + 1
    GROUP BY visitor_id
  ),
  cohort_sizes AS (
    SELECT cohort_date, COUNT(DISTINCT visitor_id) AS cohort_size
    FROM cohorts
    GROUP BY cohort_date
  ),
  activity AS (
    SELECT
      c.visitor_id,
      c.cohort_date,
      CASE WHEN period = 'week'
        THEN EXTRACT(DAYS FROM DATE_TRUNC('week', vs.started_at) - c.cohort_date)::INT / 7
        ELSE (vs.started_at::DATE - c.cohort_date)::INT
      END AS period_offset
    FROM cohorts c
    JOIN visitor_sessions vs ON vs.visitor_id = c.visitor_id
    WHERE vs.started_at >= cohort_from
      AND vs.started_at < cohort_to + max_periods * (CASE WHEN period = 'week' THEN 7 ELSE 1 END)
  )
  SELECT
    cs.cohort_date,
    cs.cohort_size,
    a.period_offset,
    COUNT(DISTINCT a.visitor_id) AS retained_count
  FROM cohort_sizes cs
  JOIN activity a ON a.cohort_date = cs.cohort_date
  WHERE a.period_offset >= 0
    AND a.period_offset <= max_periods
  GROUP BY cs.cohort_date, cs.cohort_size, a.period_offset
  ORDER BY cs.cohort_date, a.period_offset;
$$;

-- 3. 세션 목록: 최근 세션 + 이벤트 수
CREATE OR REPLACE FUNCTION admin_session_list(
  date_from DATE DEFAULT CURRENT_DATE - 7,
  date_to DATE DEFAULT CURRENT_DATE,
  lim INT DEFAULT 50,
  off_set INT DEFAULT 0
)
RETURNS TABLE (
  session_id UUID,
  visitor_id TEXT,
  user_id UUID,
  device_type TEXT,
  landing_page TEXT,
  referrer TEXT,
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  event_count BIGINT,
  analyzed BOOLEAN
)
LANGUAGE sql SECURITY DEFINER AS $$
  SELECT
    vs.id AS session_id,
    vs.visitor_id,
    vs.user_id,
    vs.device_type,
    vs.landing_page,
    vs.referrer,
    vs.started_at,
    vs.ended_at,
    (SELECT COUNT(*) FROM visitor_events ve WHERE ve.session_id = vs.id) AS event_count,
    vs.analyzed
  FROM visitor_sessions vs
  WHERE vs.started_at >= date_from
    AND vs.started_at < date_to + 1
  ORDER BY vs.started_at DESC
  LIMIT lim OFFSET off_set;
$$;

-- 4. 단일 세션 이벤트 타임라인
CREATE OR REPLACE FUNCTION admin_session_events(
  sid UUID
)
RETURNS TABLE (
  event_type TEXT,
  page TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ
)
LANGUAGE sql SECURITY DEFINER AS $$
  SELECT event_type, page, metadata, created_at
  FROM visitor_events
  WHERE session_id = sid
  ORDER BY created_at;
$$;

-- 5. 이벤트 카운트 요약 (기간별 유니크/토탈)
CREATE OR REPLACE FUNCTION admin_event_summary(
  date_from DATE DEFAULT CURRENT_DATE - 30,
  date_to DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE (
  event_type TEXT,
  unique_count BIGINT,
  total_count BIGINT
)
LANGUAGE sql SECURITY DEFINER AS $$
  SELECT
    ve.event_type,
    COUNT(DISTINCT vs.visitor_id) AS unique_count,
    COUNT(*) AS total_count
  FROM visitor_events ve
  JOIN visitor_sessions vs ON vs.id = ve.session_id
  WHERE ve.created_at >= date_from
    AND ve.created_at < date_to + 1
  GROUP BY ve.event_type
  ORDER BY total_count DESC;
$$;

-- 6. 일별 이벤트 트렌드
CREATE OR REPLACE FUNCTION admin_event_daily_trend(
  target_event TEXT,
  date_from DATE DEFAULT CURRENT_DATE - 30,
  date_to DATE DEFAULT CURRENT_DATE
)
RETURNS TABLE (
  day DATE,
  unique_count BIGINT,
  total_count BIGINT
)
LANGUAGE sql SECURITY DEFINER AS $$
  SELECT
    ve.created_at::DATE AS day,
    COUNT(DISTINCT vs.visitor_id) AS unique_count,
    COUNT(*) AS total_count
  FROM visitor_events ve
  JOIN visitor_sessions vs ON vs.id = ve.session_id
  WHERE ve.event_type = target_event
    AND ve.created_at >= date_from
    AND ve.created_at < date_to + 1
  GROUP BY ve.created_at::DATE
  ORDER BY day;
$$;
