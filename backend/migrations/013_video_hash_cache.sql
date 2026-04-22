-- 013: video_hash_cache - R79 Phase 4-A
-- 영상 중복 분석 방지를 위한 해시 컬럼 추가

-- ── jobs 테이블에 video_hash 컬럼 추가 ──────────────────────────────────
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS video_hash TEXT;

-- ── 해시 검색을 위한 인덱스 생성 ──────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_jobs_video_hash ON jobs(video_hash) WHERE video_hash IS NOT NULL;

-- ── 해시와 상태 조합 인덱스 (완료된 분석 검색용) ─────────────────────────
CREATE INDEX IF NOT EXISTS idx_jobs_hash_status ON jobs(video_hash, status) WHERE video_hash IS NOT NULL;