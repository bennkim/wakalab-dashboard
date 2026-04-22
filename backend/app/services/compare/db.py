"""Compare DB — DB 조회 함수들."""

import logging
from typing import Any

from app.services.storage import _supabase

logger = logging.getLogger(__name__)


def resolve_result_ids(job_ids: list[str]) -> list[str]:
    """job_ids → result_ids 변환. content_dna는 result_id 기반이므로."""
    sb = _supabase()
    resp = (
        sb.table("results")
        .select("id, job_id")
        .in_("job_id", job_ids)
        .execute()
    )
    if not resp.data:
        return job_ids  # fallback: 그대로 사용
    job_to_result = {r["job_id"]: r["id"] for r in resp.data}
    return [job_to_result.get(jid, jid) for jid in job_ids]


def fetch_content_dna_rows(result_ids: list[str]) -> list[dict]:
    """content_dna 테이블에서 result_ids에 해당하는 행 조회."""
    sb = _supabase()
    resp = (
        sb.table("content_dna")
        .select("*")
        .in_("result_id", result_ids)
        .execute()
    )
    return resp.data or []


def fetch_recipe_claims(result_ids: list[str]) -> dict[str, list[dict]]:
    """results 테이블에서 recipe_json의 claims 추출. {result_id: claims[]}.

    claim_groups가 있으면 core_message를 매칭 단위로 사용하고,
    없으면 기존 개별 claims 방식을 유지한다.
    """
    sb = _supabase()
    out: dict[str, list[dict]] = {}
    for rid in result_ids:
        try:
            # result_ids는 resolve_result_ids()로 변환된 result.id
            resp = (
                sb.table("results")
                .select("recipe_json")
                .eq("id", rid)
                .single()
                .execute()
            )
            if resp.data and resp.data.get("recipe_json"):
                recipe = resp.data["recipe_json"]
                product = recipe.get("product", {})
                claim_groups = product.get("claim_groups")
                if claim_groups:
                    # claim_groups 기반: core_message를 매칭 단위로 사용
                    out[rid] = [
                        {
                            "claim": g.get("core_message", ""),
                            "type": "group",
                            "mention_count": g.get("mention_count", 0),
                            "sub_claims": g.get("sub_claims", []),
                            "_from_group": True,
                        }
                        for g in claim_groups
                    ]
                else:
                    # 기존 방식: 개별 claims
                    out[rid] = product.get("claims", [])
            else:
                out[rid] = []
        except Exception:
            out[rid] = []
    return out


def _get_content_dna_value(job_id: str, field: str):
    """content_dna 테이블에서 특정 필드 값 조회. job_id → result_id 변환 포함."""
    try:
        sb = _supabase()
        # job_id → result_id
        res = sb.table("results").select("id").eq("job_id", job_id).limit(1).execute()
        if not res.data:
            return None
        result_id = res.data[0]["id"]
        dna = sb.table("content_dna").select(field).eq("result_id", result_id).limit(1).execute()
        if dna.data and dna.data[0].get(field) is not None:
            return dna.data[0][field]
    except Exception as e:
        logger.warning("[CROSS] _get_content_dna_value failed | job_id=%s, field=%s, error=%s", job_id, field, e)
    return None
