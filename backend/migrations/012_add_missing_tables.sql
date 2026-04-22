-- 012: analysis_blocks, analysis_claims 테이블 생성
-- R77 Phase 2-B: 누락된 분석 테이블 추가

-- ── analysis_blocks ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS analysis_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  result_id UUID REFERENCES results(id) ON DELETE CASCADE,
  block_index INT NOT NULL,
  block_type TEXT NOT NULL,
  start_time FLOAT,
  end_time FLOAT,
  duration FLOAT,
  appeal_type TEXT,
  style_tags TEXT[],
  confidence FLOAT,
  description TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_analysis_blocks_result ON analysis_blocks(result_id);
CREATE INDEX IF NOT EXISTS idx_analysis_blocks_type ON analysis_blocks(block_type);
CREATE INDEX IF NOT EXISTS idx_analysis_blocks_time ON analysis_blocks(start_time, end_time);

-- ── analysis_claims ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS analysis_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  result_id UUID REFERENCES results(id) ON DELETE CASCADE,
  claim_text TEXT NOT NULL,
  claim_type TEXT,
  confidence FLOAT,
  source_timestamp FLOAT,
  verification_status TEXT,
  supporting_evidence TEXT[],
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_analysis_claims_result ON analysis_claims(result_id);
CREATE INDEX IF NOT EXISTS idx_analysis_claims_type ON analysis_claims(claim_type);
CREATE INDEX IF NOT EXISTS idx_analysis_claims_confidence ON analysis_claims(confidence);