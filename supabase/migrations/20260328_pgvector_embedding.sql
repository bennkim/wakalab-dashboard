-- R60: pgvector 임베딩 + 하이브리드 검색 준비
-- pgvector 확장 활성화
CREATE EXTENSION IF NOT EXISTS vector;

-- analysis_summary에 embedding 컬럼 추가 (3072차원 — gemini-embedding-001)
ALTER TABLE analysis_summary
ADD COLUMN IF NOT EXISTS embedding vector(3072);

-- 벡터 검색용 IVFFlat 인덱스 (코사인 유사도)
-- HNSW는 2000차원 제한 → IVFFlat 사용 (3072차원 지원)
-- 데이터 100건 이상 쌓인 후 인덱스 생성 권장 (지금은 주석 처리)
-- CREATE INDEX IF NOT EXISTS idx_as_embedding
-- ON analysis_summary
-- USING ivfflat (embedding vector_cosine_ops) WITH (lists = 10);

-- 키워드 검색용 평문 컬럼
ALTER TABLE analysis_summary
ADD COLUMN IF NOT EXISTS search_text_raw TEXT;

-- tsvector generated column (평문 → 자동 변환)
ALTER TABLE analysis_summary
ADD COLUMN IF NOT EXISTS search_tsv tsvector
  GENERATED ALWAYS AS (to_tsvector('simple', coalesce(search_text_raw, ''))) STORED;

-- GIN 인덱스 on search_tsv
CREATE INDEX IF NOT EXISTS idx_as_search_tsv
ON analysis_summary USING gin(search_tsv);
