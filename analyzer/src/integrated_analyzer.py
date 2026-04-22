"""Phase C-9: 3-stage integrated analysis (Classification → Simultaneous → Diagnosis).

Combines all prior phase data into a unified diagnosis:
  Stage 1: Classification (from Phase 0/0.1)
  Stage 2: Simultaneous multi-axis analysis (weighted by style profile)
  Stage 3: Integrated diagnosis + prescriptions

Usage:
    from src.integrated_analyzer import run_integrated_analysis
    diagnosis = run_integrated_analysis(recipe_data, stt_result, style, caption_map)
"""

from __future__ import annotations

import logging

logger = logging.getLogger(__name__)

# Re-export everything from the split modules
from .classifier import *
from .content_analyzer import *  
from .diagnosis import *


def run_integrated_analysis(
    recipe: dict,
    stt_data: dict | None = None,
    product_data: dict | None = None,
    caption_map: dict | None = None,
    raw_temporal: dict | None = None,
    *,
    style_data: dict | None = None,  # backward compat
) -> IntegratedDiagnosis:
    """Run 3-stage integrated analysis.

    Args:
        recipe: VideoRecipe dict (from Phase 6 or partial)
        stt_data: Phase 0 STT result dict
        product_data: Phase 0.1 product scan dict
        caption_map: C-8 caption map dict
        style_data: DEPRECATED — backward compat, falls back to product_data

    Returns:
        IntegratedDiagnosis with all three stages.
    """
    # Backward compatibility: if product_data not provided, try style_data
    if product_data is None and style_data is not None:
        product_data = style_data
        
    from .style_profiles import get_category_profile

    # ── Stage 1: Classification ──────────────────────────────────────────
    category_key, category_ko, nar_type = classify_video(product_data, stt_data)
    
    profile = get_category_profile(category_key)
    duration = (recipe.get("meta") or {}).get("duration", 30)

    # ── Stage 2: Simultaneous multi-axis analysis ────────────────────────
    dimensions = calculate_dimension_scores(
        recipe=recipe,
        stt_data=stt_data,
        caption_map=caption_map,
        raw_temporal=raw_temporal,
        category_key=category_key,
        duration=duration,
        narration_type=nar_type,
    )

    # ── Stage 3: Integrated diagnosis ────────────────────────────────────
    return generate_diagnosis(
        recipe=recipe,
        dimensions=dimensions,
        profile=profile,
        stt_data=stt_data,
        caption_map=caption_map,
        duration=duration,
        category_key=category_key,
        category_ko=category_ko,
        narration_type=nar_type,
        raw_temporal=raw_temporal,
    )