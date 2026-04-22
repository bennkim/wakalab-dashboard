"""Normalized data persistence: summary, claims, blocks, scenes."""

import json
import logging

from app.services.storage import _supabase
from app.services.category import _resolve_category_id
from app.services.embedding import build_embedding_text, generate_embedding, build_search_text

logger = logging.getLogger(__name__)


def _build_summary(recipe_json: dict) -> dict:
    """Extract key fields from V2 recipe for quick dashboard rendering."""
    identity = recipe_json.get("identity", {})
    product = recipe_json.get("product", {})
    style = recipe_json.get("style", {})
    visual = recipe_json.get("visual", {})
    scenes = visual.get("scenes", [])
    engagement = recipe_json.get("engagement") or {}
    meta = recipe_json.get("meta", {})
    summary_block = recipe_json.get("summary", {})
    script = recipe_json.get("script", {})
    retention = engagement.get("retention_analysis", {})
    dropoff = engagement.get("dropoff_analysis", {})

    return {
        "duration_sec": meta.get("duration"),
        "scene_count": len(scenes),
        "category": identity.get("category") or product.get("category"),
        "platform": identity.get("platform") or meta.get("platform"),
        "style_primary": style.get("primary"),
        "style_secondary": style.get("secondary"),
        "strategy": summary_block.get("strategy"),
        "hook_strength": retention.get("hook_strength"),
        "hook_reason": retention.get("hook_reason"),
        "risk_zones_count": len(dropoff.get("risk_zones", [])),
        "product_name": product.get("name"),
        "brand": product.get("brand"),
        "claims_count": len(product.get("claims", [])),
        "block_count": len(script.get("blocks", [])),
        "flow_order": script.get("flow_order", []),
    }


def _save_normalized_data(result_id: str, recipe_json: dict, job_id: str) -> None:
    """분석 결과를 정규화 테이블(analysis_claims, analysis_blocks, analysis_scenes)에 저장."""
    sb = _supabase()
    category_id = _resolve_category_id(recipe_json)
    product = recipe_json.get("product", {})
    script = recipe_json.get("script", {})

    # ── Blocks INSERT (먼저 — claim에서 block_id 참조) ──
    blocks = script.get("blocks", [])
    block_rows = []
    for i, b in enumerate(blocks):
        alpha = b.get("alpha", {})
        block_rows.append({
            "result_id": result_id,
            "job_id": job_id,
            "block_order": i,
            "block_type": b.get("block_type") or b.get("block", ""),
            "block_text": b.get("text", ""),
            "alpha_emotion": b.get("alpha_emotion") or alpha.get("emotion"),
            "alpha_structure": b.get("alpha_structure") or alpha.get("structure"),
            "alpha_connection": b.get("alpha_connection") or alpha.get("connection"),
            "category_id": category_id,
            "time_range": b.get("time_range"),
            "position_slot": b.get("position_slot"),
            "hook_zone": b.get("hook_zone", False),
        })

    block_id_map: dict[int, str] = {}  # block_order → DB id
    if block_rows:
        resp = sb.table("analysis_blocks").insert(block_rows).execute()
        if resp.data:
            for row in resp.data:
                block_id_map[row["block_order"]] = row["id"]
        print(f"[pipeline:{job_id[:8]}] 💾 {len(block_rows)} blocks saved", flush=True)

    # ── Claims INSERT (block_id 참조) ──
    # P7 block_analyses에서 claims 추출
    block_analyses = product.get("block_analyses", [])
    claim_rows = []
    for ba in block_analyses:
        bi = ba.get("block_index", 0)
        block_db_id = block_id_map.get(bi)
        for c in ba.get("claims", []):
            claim_rows.append({
                "result_id": result_id,
                "block_id": block_db_id,
                "claim": c.get("claim") or c.get("text", ""),
                "claim_type": c.get("type"),
                "claim_layer": c.get("layer"),
                "verifiable": c.get("verifiable"),
                "source": c.get("source"),
                "translation": c.get("translation"),
                "strategy": c.get("strategy"),
                "claim_level": c.get("level"),
                "appeal_direction": c.get("appeal_direction"),
                "category_id": category_id,
            })

    # 기존 claims (product.claims) fallback
    if not claim_rows:
        old_claims = product.get("claims", [])
        for c in old_claims:
            claim_rows.append({
                "result_id": result_id,
                "claim": c.get("claim") or c.get("text", ""),
                "claim_type": c.get("type"),
                "claim_layer": c.get("layer"),
                "verifiable": c.get("verifiable"),
                "source": c.get("source"),
                "translation": c.get("translation"),
                "strategy": c.get("strategy"),
                "claim_level": c.get("level"),
                "appeal_direction": c.get("appeal_direction"),
                "category_id": category_id,
            })

    if claim_rows:
        sb.table("analysis_claims").insert(claim_rows).execute()
        print(f"[pipeline:{job_id[:8]}] 💾 {len(claim_rows)} claims saved", flush=True)

    # ── Scenes INSERT ──
    scenes = recipe_json.get("visual", {}).get("scenes", [])
    scene_rows = []
    for i, scene in enumerate(scenes):
        tr = scene.get("time_range", [0, 0])
        scene_rows.append({
            "result_id": result_id,
            "category_id": category_id,
            "scene_order": i + 1,
            "time_start": tr[0] if len(tr) > 0 else 0,
            "time_end": tr[1] if len(tr) > 1 else 0,
            "style": scene.get("style"),
            "style_sub": scene.get("style_sub"),
            "role": scene.get("role"),
            "visual_forms": json.dumps(scene.get("visual_forms", [])),
            "block_refs": json.dumps(scene.get("block_refs", [])),
            "description": scene.get("description"),
        })

    if scene_rows:
        try:
            sb.table("analysis_scenes").insert(scene_rows).execute()
            print(f"[pipeline:{job_id[:8]}] 💾 {len(scene_rows)} scenes saved", flush=True)
        except Exception as e:
            logger.warning(f"[pipeline:{job_id[:8]}] scenes insert failed: {e}")


def _save_analysis_summary(result_id: str, job_id: str, recipe_json: dict, user_id: str = None) -> None:
    """분석 결과 메타데이터를 analysis_summary 테이블에 정규화 저장."""
    identity = recipe_json.get("identity", {})
    product = recipe_json.get("product", {})
    meta = recipe_json.get("meta", {})
    script = recipe_json.get("script", {})
    style = recipe_json.get("style", {})
    engagement = recipe_json.get("engagement") or {}
    evaluation = recipe_json.get("evaluation") or {}
    hook_analysis = recipe_json.get("hook_analysis") or {}
    visual = recipe_json.get("visual", {})
    rhythm = visual.get("rhythm", {}) or {}

    blocks = script.get("blocks", [])
    flow_order = script.get("flow_order", [])
    claims = product.get("claims", [])
    retention = engagement.get("retention_analysis", {})
    hp = meta.get("human_presence", {})

    # primary appeal: most frequent appeal_type
    appeal_counts: dict[str, int] = {}
    for c in claims:
        at = c.get("type", "unknown")
        appeal_counts[at] = appeal_counts.get(at, 0) + 1
    primary_appeal = max(appeal_counts, key=appeal_counts.get) if appeal_counts else None

    # strategy types
    strategies = list(set(c.get("strategy") for c in claims if c.get("strategy")))

    # dominant style
    dist = style.get("distribution", {})
    dominant_style = max(dist, key=dist.get) if dist else None

    row = {
        "result_id": result_id,
        "job_id": job_id,
        "user_id": user_id,
        "category": identity.get("category_ko"),
        "sub_category": identity.get("sub_category_ko"),
        "platform": identity.get("platform") or meta.get("platform"),
        "duration_sec": meta.get("duration"),
        "product_name": product.get("name"),
        "product_brand": product.get("brand"),
        "block_count": len(blocks),
        "block_pattern": "→".join(flow_order) if flow_order else None,
        "hook_sub": retention.get("hook_scan", {}).get("hook_sub") if isinstance(retention, dict) else None,
        "hook_strength": retention.get("hook_strength") if isinstance(retention, dict) else None,
        "primary_appeal": primary_appeal,
        "claim_count": len(claims),
        "strategy_types": strategies,
        "dominant_style": dominant_style,
        "style_distribution": dist if dist else None,
        "core_persuasion": evaluation.get("core_persuasion") if isinstance(evaluation, dict) else None,
        "evaluation_json": json.dumps(evaluation, ensure_ascii=False) if evaluation else None,
        "has_face": hp.get("has_face", False) if isinstance(hp, dict) else bool(hp),
        "face_exposure_pct": hp.get("face_exposure_pct", 0) if isinstance(hp, dict) else 0,
        "product_exposure_pct": meta.get("product_exposure_pct", 0),
        "hook_script_type": hook_analysis.get("script_hook_type"),
        "hook_visual_type": hook_analysis.get("visual_hook_type"),
        "flow_order_array": script.get("flow_order"),
        "avg_attention": rhythm.get("attention_curve", {}).get("avg") if rhythm else None,
        "cut_rhythm_enum": rhythm.get("cut_rhythm") if rhythm else None,
        "total_cuts": rhythm.get("total_cuts") if rhythm else None,
        "avg_cut_duration": rhythm.get("avg_cut_duration") if rhythm else None,
        "product_category_enum": identity.get("category"),
        "product_subcategory_enum": identity.get("sub_category"),
        "alpha_summary": script.get("alpha_summary") if script.get("alpha_summary") else None,
    }

    _supabase().table("analysis_summary").insert(row).execute()
    print(f"[pipeline:{job_id[:8]}] 💾 analysis_summary saved", flush=True)

    # 임베딩 생성 + 저장 (실패해도 분석 저장에 영향 없음)
    try:
        emb_text = build_embedding_text(row)
        embedding = generate_embedding(emb_text, task_type="RETRIEVAL_DOCUMENT")
        search_raw = build_search_text(row)
        if embedding:
            _supabase().table("analysis_summary").update({
                "embedding": embedding,
                "search_text_raw": search_raw,
            }).eq("result_id", result_id).execute()
            print(f"[pipeline:{job_id[:8]}] 🧠 embedding saved ({len(embedding)} dims)", flush=True)
        else:
            print(f"[pipeline:{job_id[:8]}] ⚠️ embedding generation failed", flush=True)
    except Exception as exc:
        print(f"[pipeline:{job_id[:8]}] ⚠️ embedding save failed: {exc}", flush=True)
