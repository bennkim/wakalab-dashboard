"""Phase C-9: Classification module.

Classification logic for categorizing videos and determining narration type.
"""

from __future__ import annotations


def classify_video(
    product_data: dict | None = None,
    stt_data: dict | None = None,
) -> tuple[str, str, str]:
    """Classify video into category and determine narration type.
    
    Args:
        product_data: Product scan result from Phase 0.1
        stt_data: STT result from Phase 0
        
    Returns:
        tuple of (category_key, category_ko, narration_type)
    """
    from .product_scanner import CATEGORY_LABELS_KO
    
    # Extract category from product data
    category_key = (product_data or {}).get("category", "general")
    category_ko = CATEGORY_LABELS_KO.get(category_key, category_key)
    
    # Determine narration type from STT data
    nar_type = (stt_data or {}).get("narration_type", "silent")
    
    return category_key, category_ko, nar_type