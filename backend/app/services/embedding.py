"""Embedding service using Gemini gemini-embedding-001 (3072 dimensions)."""

import logging
from google import genai
from app.config import GEMINI_API_KEY
from app.services.storage import _supabase

logger = logging.getLogger(__name__)

# google-genai SDK (not google-generativeai)
_client = genai.Client(api_key=GEMINI_API_KEY)

EMBEDDING_MODEL = "gemini-embedding-001"
EMBEDDING_DIM = 3072


def build_embedding_text(summary_row: dict) -> str:
    """analysis_summary row에서 임베딩용 텍스트를 조합."""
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
    """Gemini 임베딩 생성. 실패 시 None 반환 (절대 예외 전파 안 함)."""
    try:
        result = _client.models.embed_content(
            model=EMBEDDING_MODEL,
            contents=text,
        )
        # google-genai SDK returns result.embeddings[0].values
        embedding = None
        if hasattr(result, 'embeddings') and result.embeddings:
            embedding = list(result.embeddings[0].values)
        if embedding and len(embedding) == EMBEDDING_DIM:
            return embedding
        logger.warning("Unexpected embedding dimension: %s", len(embedding) if embedding else 0)
        return embedding
    except Exception as exc:
        logger.error("Embedding generation failed: %s", exc)
        return None


def build_search_text(summary_row: dict) -> str:
    """tsvector용 평문 텍스트 (키워드 검색용)."""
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


def backfill_embeddings():
    """기존 analysis_summary 데이터에 임베딩 백필."""
    sb = _supabase()
    rows = sb.table("analysis_summary").select("*").is_("embedding", "null").execute()

    total = len(rows.data or [])
    print(f"Backfill target: {total} rows")

    for i, row in enumerate(rows.data or []):
        text = build_embedding_text(row)
        embedding = generate_embedding(text)
        search_raw = build_search_text(row)
        if embedding:
            sb.table("analysis_summary").update({
                "embedding": embedding,
                "search_text_raw": search_raw,
            }).eq("id", row["id"]).execute()
            print(f"[{i+1}/{total}] Backfilled: {row['id'][:8]}")
        else:
            print(f"[{i+1}/{total}] Skipped (no embedding): {row['id'][:8]}")
