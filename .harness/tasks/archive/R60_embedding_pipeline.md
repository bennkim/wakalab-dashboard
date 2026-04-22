# R60: 임베딩 저장 파이프라인 (gemini-embedding-001)

## 배경
와카랩의 진짜 가치는 쌓인 분석 데이터에서 인사이트를 뽑는 것.
분석 시마다 임베딩을 생성·저장해두면, 나중에 하이브리드 검색(키워드+벡터) 구현 시 과거 데이터도 즉시 활용 가능.

## 목표
1. pgvector 확장 활성화
2. analysis_summary에 embedding 컬럼 추가
3. 분석 완료 시 자동 임베딩 생성 + 저장
4. 기존 분석 결과 백필 함수 준비

---

## Phase 1: DB 스키마

### Supabase 마이그레이션: `supabase/migrations/20260317_pgvector_embedding.sql`

```sql
-- pgvector 확장 활성화
CREATE EXTENSION IF NOT EXISTS vector;

-- analysis_summary에 embedding 컬럼 추가 (3072차원 — gemini-embedding-001)
ALTER TABLE analysis_summary 
ADD COLUMN IF NOT EXISTS embedding vector(3072);

-- 벡터 검색용 HNSW 인덱스 (코사인 유사도)
-- 데이터 1000건 이상 쌓이면 효과 있음, 지금은 미리 생성
CREATE INDEX IF NOT EXISTS idx_as_embedding 
ON analysis_summary 
USING hnsw (embedding vector_cosine_ops);

-- 전문 검색용 tsvector 컬럼 (하이브리드 검색 준비)
ALTER TABLE analysis_summary
ADD COLUMN IF NOT EXISTS search_text tsvector;

-- search_text 인덱스
CREATE INDEX IF NOT EXISTS idx_as_search_text
ON analysis_summary USING gin(search_text);
```

---

## Phase 2: 임베딩 서비스

### 파일: `backend/app/services/embedding.py` (신규)

```python
"""Embedding service using Gemini gemini-embedding-001 (3072 dimensions)."""

import logging
import google.generativeai as genai
from app.config import GEMINI_API_KEY

logger = logging.getLogger(__name__)

# Gemini API 설정
genai.configure(api_key=GEMINI_API_KEY)

EMBEDDING_MODEL = "models/gemini-embedding-001"
EMBEDDING_DIM = 3072


def build_embedding_text(summary_row: dict) -> str:
    """analysis_summary row에서 임베딩용 텍스트를 조합.
    
    포함 항목:
    - category + sub_category
    - product_name + product_brand
    - platform
    - block_pattern (flow 구조)
    - primary_appeal + strategy_types
    - dominant_style
    - core_persuasion
    - hook_sub + hook_strength
    
    예시 출력:
    "건강기능식품 > 착즙음료 | 브랜드: OOO | 플랫폼: tiktok | 
     구조: hook→differentiation→promotion→cta | 소구: value (가격앵커링, 손실회피) | 
     스타일: promotion | 착즙 제품의 가격 경쟁력을 스토리텔링으로 소구"
    """
    parts = []
    
    cat = summary_row.get("category") or ""
    sub = summary_row.get("sub_category") or ""
    if cat:
        parts.append(f"{cat} > {sub}" if sub else cat)
    
    name = summary_row.get("product_name") or ""
    brand = summary_row.get("product_brand") or ""
    if name:
        parts.append(f"제품: {name}")
    if brand:
        parts.append(f"브랜드: {brand}")
    
    platform = summary_row.get("platform") or ""
    if platform:
        parts.append(f"플랫폼: {platform}")
    
    pattern = summary_row.get("block_pattern") or ""
    if pattern:
        parts.append(f"구조: {pattern}")
    
    appeal = summary_row.get("primary_appeal") or ""
    strategies = summary_row.get("strategy_types") or []
    if appeal:
        strat_str = ", ".join(strategies) if strategies else ""
        parts.append(f"소구: {appeal}" + (f" ({strat_str})" if strat_str else ""))
    
    style = summary_row.get("dominant_style") or ""
    if style:
        parts.append(f"스타일: {style}")
    
    hook = summary_row.get("hook_sub") or ""
    if hook:
        parts.append(f"훅: {hook}")
    
    persuasion = summary_row.get("core_persuasion") or ""
    if persuasion:
        parts.append(persuasion)
    
    return " | ".join(parts)


def generate_embedding(text: str, task_type: str = "RETRIEVAL_DOCUMENT") -> list[float] | None:
    """Gemini 임베딩 생성.
    
    task_type:
      - "RETRIEVAL_DOCUMENT": 문서 저장 시
      - "RETRIEVAL_QUERY": 검색 쿼리 시
      - "SEMANTIC_SIMILARITY": 유사도 비교 시
    
    Returns: 3072차원 float 리스트 또는 실패 시 None
    """
    try:
        result = genai.embed_content(
            model=EMBEDDING_MODEL,
            content=text,
            task_type=task_type,
        )
        embedding = result.get("embedding") or (result.get("embeddings") or [None])[0]
        if embedding and len(embedding) == EMBEDDING_DIM:
            return embedding
        logger.warning("Unexpected embedding dimension: %s", len(embedding) if embedding else 0)
        return embedding  # 차원이 달라도 일단 반환
    except Exception as exc:
        logger.error("Embedding generation failed: %s", exc)
        return None


def build_search_text(summary_row: dict) -> str:
    """tsvector용 텍스트 (키워드 검색용).
    
    카테고리 + 제품명 + 브랜드 + 전략 + core_persuasion 등 평문 조합.
    """
    parts = []
    for key in ["category", "sub_category", "product_name", "product_brand", 
                 "platform", "primary_appeal", "dominant_style", "core_persuasion",
                 "hook_sub", "block_pattern"]:
        val = summary_row.get(key)
        if val:
            parts.append(str(val))
    strategies = summary_row.get("strategy_types") or []
    parts.extend(strategies)
    return " ".join(parts)
```

---

## Phase 3: _save_analysis_summary에 임베딩 추가

### 파일: `backend/app/services/normalized.py` 수정

기존 `_save_analysis_summary()` 함수 끝부분에 임베딩 생성+저장 추가:

```python
from app.services.embedding import build_embedding_text, generate_embedding, build_search_text

# 기존 row insert 후...
_supabase().table("analysis_summary").insert(row).execute()

# 임베딩 생성 + 저장 (비동기 아님, 파이프라인 끝이라 시간 여유)
try:
    emb_text = build_embedding_text(row)
    embedding = generate_embedding(emb_text, task_type="RETRIEVAL_DOCUMENT")
    search_text = build_search_text(row)
    
    if embedding:
        _supabase().table("analysis_summary").update({
            "embedding": embedding,
            "search_text": search_text,  # tsvector는 DB에서 자동 변환됨? 아니면 to_tsvector 필요
        }).eq("result_id", result_id).execute()
        print(f"[pipeline:{job_id[:8]}] 🧠 embedding saved ({len(embedding)} dims)", flush=True)
    else:
        print(f"[pipeline:{job_id[:8]}] ⚠️ embedding generation failed", flush=True)
except Exception as exc:
    print(f"[pipeline:{job_id[:8]}] ⚠️ embedding save failed: {exc}", flush=True)
```

주의: search_text 컬럼이 tsvector 타입이므로, Supabase REST API로 직접 넣으려면 
DB 트리거 또는 RPC로 to_tsvector('simple', text)를 사용해야 할 수 있음.

대안: search_text를 TEXT 타입으로 변경하고, 별도 generated column으로 tsvector 생성
```sql
ALTER TABLE analysis_summary DROP COLUMN IF EXISTS search_text;
ALTER TABLE analysis_summary ADD COLUMN search_text_raw TEXT;
ALTER TABLE analysis_summary ADD COLUMN search_tsv tsvector 
  GENERATED ALWAYS AS (to_tsvector('simple', coalesce(search_text_raw, ''))) STORED;
CREATE INDEX IF NOT EXISTS idx_as_search_tsv ON analysis_summary USING gin(search_tsv);
```
→ 이 방식이 더 안전. REST API에서 search_text_raw에 TEXT 넣으면 자동 tsvector 생성.

---

## Phase 4: 백필 스크립트 (기존 데이터용)

### 파일: `backend/app/services/embedding.py`에 추가

```python
def backfill_embeddings():
    """기존 analysis_summary 데이터에 임베딩 백필.
    embedding이 null인 행을 찾아서 생성."""
    sb = _supabase()
    rows = sb.table("analysis_summary").select("*").is_("embedding", "null").execute()
    
    for row in rows.data or []:
        text = build_embedding_text(row)
        embedding = generate_embedding(text)
        search_raw = build_search_text(row)
        if embedding:
            sb.table("analysis_summary").update({
                "embedding": embedding,
                "search_text_raw": search_raw,
            }).eq("id", row["id"]).execute()
            print(f"Backfilled: {row['id'][:8]}")
```

### 파일: `scripts/backfill_embeddings.py` (신규, 원타임 실행용)

```python
#!/usr/bin/env python3
"""기존 분석 결과에 임베딩 백필."""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from app.services.embedding import backfill_embeddings
backfill_embeddings()
```

---

## 수정 파일 요약

| Phase | 파일 | 유형 |
|-------|------|------|
| P1 | `supabase/migrations/20260317_pgvector_embedding.sql` | 신규 |
| P2 | `backend/app/services/embedding.py` | 신규 |
| P3 | `backend/app/services/normalized.py` | 수정 (임베딩 추가) |
| P4 | `scripts/backfill_embeddings.py` | 신규 |

## 완료 기준
- [ ] pgvector 확장 활성화
- [ ] analysis_summary에 embedding vector(3072) 컬럼
- [ ] analysis_summary에 search_text_raw TEXT + search_tsv tsvector GENERATED 컬럼
- [ ] embedding.py: build_embedding_text + generate_embedding + build_search_text
- [ ] 분석 완료 시 자동 임베딩 생성+저장
- [ ] 백필 스크립트 준비
- [ ] python3 -m py_compile 통과
- [ ] 기존 기능 regression 없음 (임베딩 실패해도 분석 결과 저장은 정상)

## 주의
- 임베딩 실패는 분석 실패로 이어지면 안 됨 (try-except 필수)
- Gemini API 호출 1회 추가 (분석당 ~0.1초, 무료 티어 내)
- google-generativeai 패키지는 이미 requirements.txt에 있음 (파이프라인에서 사용 중)
