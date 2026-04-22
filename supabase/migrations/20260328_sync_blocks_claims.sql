-- ============================================================
-- Migration: analysis_blocks + analysis_claims 스키마 동기화
-- Prod DB를 코드(dev) 기준으로 맞춤
-- 데이터 0건 확인 완료 → DROP & CREATE 안전
-- ============================================================

-- ── 1. analysis_blocks: DROP & CREATE ──

-- 기존 RLS 정책 제거
DROP POLICY IF EXISTS "Users can view own blocks" ON analysis_blocks;
DROP POLICY IF EXISTS "Service role full access blocks" ON analysis_blocks;
DROP POLICY IF EXISTS "Service role full access analysis_blocks" ON analysis_blocks;

-- 기존 인덱스 제거
DROP INDEX IF EXISTS idx_analysis_blocks_result;
DROP INDEX IF EXISTS idx_analysis_blocks_type;
DROP INDEX IF EXISTS idx_analysis_blocks_time;

-- 테이블 재생성
DROP TABLE IF EXISTS analysis_blocks CASCADE;

CREATE TABLE analysis_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  result_id UUID REFERENCES results(id) ON DELETE CASCADE,
  claim_id UUID,
  block_order INT,
  block_type TEXT,
  block_text TEXT,
  alpha_emotion TEXT,
  alpha_structure TEXT,
  alpha_connection TEXT,
  product_claim_ref TEXT,
  benefit_sub TEXT,
  category_id TEXT,
  time_range TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_analysis_blocks_result ON analysis_blocks(result_id);
CREATE INDEX idx_analysis_blocks_type ON analysis_blocks(block_type);

-- RLS
ALTER TABLE analysis_blocks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own blocks" ON analysis_blocks
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM results r JOIN jobs j ON j.id = r.job_id WHERE r.id = analysis_blocks.result_id AND j.user_id = auth.uid())
  );

CREATE POLICY "Service role full access blocks" ON analysis_blocks
  FOR ALL USING (auth.role() = 'service_role');


-- ── 2. analysis_claims: DROP & CREATE ──

-- 기존 RLS 정책 제거
DROP POLICY IF EXISTS "Users can view own claims" ON analysis_claims;
DROP POLICY IF EXISTS "Service role full access claims" ON analysis_claims;
DROP POLICY IF EXISTS "Service role full access analysis_claims" ON analysis_claims;

-- 기존 인덱스 제거
DROP INDEX IF EXISTS idx_analysis_claims_result;
DROP INDEX IF EXISTS idx_analysis_claims_type;
DROP INDEX IF EXISTS idx_analysis_claims_confidence;

-- 테이블 재생성
DROP TABLE IF EXISTS analysis_claims CASCADE;

CREATE TABLE analysis_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  result_id UUID REFERENCES results(id) ON DELETE CASCADE,
  claim TEXT,
  claim_type TEXT,
  claim_layer TEXT,
  verifiable BOOLEAN,
  source TEXT,
  translation TEXT,
  strategy TEXT,
  category_id TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_analysis_claims_result ON analysis_claims(result_id);
CREATE INDEX idx_analysis_claims_type ON analysis_claims(claim_type);

-- RLS
ALTER TABLE analysis_claims ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own claims" ON analysis_claims
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM results r JOIN jobs j ON j.id = r.job_id WHERE r.id = analysis_claims.result_id AND j.user_id = auth.uid())
  );

CREATE POLICY "Service role full access claims" ON analysis_claims
  FOR ALL USING (auth.role() = 'service_role');


-- ── 3. 검증 쿼리 ──
SELECT 
  table_name, 
  column_name, 
  data_type 
FROM information_schema.columns 
WHERE table_name IN ('analysis_blocks', 'analysis_claims') 
  AND table_schema = 'public'
ORDER BY table_name, ordinal_position;
