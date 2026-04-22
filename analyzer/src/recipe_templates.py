"""Recipe builder templates and constants.

Constants, mapping dictionaries, and template definitions used by recipe_builder.py
for normalizing LLM outputs and maintaining consistent data structures.
"""

from __future__ import annotations

# ── Normalization maps for LLM outputs ──────────────────────────────────────

_PLATFORM_MAP = {
    "tiktok": "tiktok", "reels": "reels", "shorts": "shorts", "ad": "ad",
    "instagram reels": "reels", "youtube shorts": "shorts",
}

_CATEGORY_MAP = {
    "beauty": "beauty", "food": "food", "tech": "tech", "fashion": "fashion",
    "health": "health", "home": "home", "finance": "finance", "education": "education",
    "food & beverage": "food", "food_beverage": "food",
    "skincare": "beauty", "cosmetics": "beauty",
    "technology": "tech", "electronics": "tech",
    "fitness": "health", "wellness": "health",
}

_STRUCTURE_TYPE_MAP = {
    "problem_solution": "problem_solution", "before_after": "before_after",
    "demo": "demo", "review": "review", "listicle": "listicle",
    "story": "story", "trend_ride": "trend_ride",
    "demonstration": "demo", "product_demo": "demo",
    "problem/solution": "problem_solution", "problem solution": "problem_solution",
}

_MUSIC_GENRE_MAP = {
    "upbeat_pop": "upbeat_pop", "lo_fi": "lo_fi", "dramatic": "dramatic",
    "trending_sound": "trending_sound", "acoustic": "acoustic", "edm": "edm", "none": "none",
    "n/a": "none", "no music": "none",
}

_ENERGY_PROFILE_MAP = {
    "steady": "steady", "building": "building", "drop": "drop", "calm_to_hype": "calm_to_hype",
    "n/a": "steady",
}

_VOICE_TYPE_MAP = {
    "narration": "narration", "dialogue": "dialogue", "voiceover": "voiceover",
    "tts": "tts", "none": "none",
    "female": "voiceover", "male": "voiceover",
    "female voiceover": "voiceover", "male voiceover": "voiceover",
    "n/a": "none",
}

_VOICE_TONE_MAP = {
    "conversational": "conversational", "professional": "professional",
    "excited": "excited", "asmr": "asmr", "storytelling": "storytelling",
    "informative": "professional", "enthusiastic": "excited",
}

_SFX_FREQ_MAP = {
    "heavy": "heavy", "moderate": "moderate", "minimal": "minimal", "none": "none",
    "n/a": "none",
}

_REVEAL_TIMING_MAP = {
    "immediate": "immediate", "gradual": "gradual", "delayed_reveal": "delayed_reveal",
    "teaser": "teaser", "early": "immediate",
}

_DEMO_METHOD_MAP = {
    "in_use": "in_use", "comparison": "comparison", "transformation": "transformation",
    "testimonial": "testimonial", "spec_highlight": "spec_highlight", "unboxing": "unboxing",
    "demonstration": "in_use", "demo": "in_use",
}

_PRICE_FRAMING_MAP = {
    "discount": "discount", "per_day": "per_day", "vs_competitor": "vs_competitor",
    "bundle": "bundle", "none": "none",
    "secret": "discount", "special": "discount", "exclusive": "discount",
}

_SOCIAL_PROOF_MAP = {
    "reviews": "reviews", "ugc": "ugc", "numbers": "numbers",
    "celebrity": "celebrity", "expert": "expert", "none": "none",
    "n/a": "none",
}

_URGENCY_MAP = {
    "time_limit": "time_limit", "stock_limit": "stock_limit",
    "trend": "trend", "none": "none",
    "hurry": "time_limit", "limited": "stock_limit",
}

_ASPECT_RATIO_MAP = {
    "9:16": "9:16", "1:1": "1:1", "16:9": "16:9",
}

_COLOR_GRADING_MAP = {
    "warm_filter": "warm_filter", "natural": "natural", "high_contrast": "high_contrast",
    "desaturated": "desaturated", "brand_color_heavy": "brand_color_heavy",
}

_BRIGHTNESS_PROFILE_MAP = {
    "consistent": "consistent", "dark_to_bright": "dark_to_bright",
    "bright_to_dark": "bright_to_dark", "varied": "varied",
}

_TRANSITION_STYLE_MAP = {
    "hard_cut": "hard_cut", "fade": "fade", "swipe": "swipe",
    "zoom": "zoom", "mixed": "mixed",
    "dissolve": "fade", "zoom_transition": "zoom",
}


def normalize_value(value: str, mapping: dict[str, str], default: str) -> str:
    """Normalize a string value using a lookup map (case-insensitive)."""
    lower = value.lower().strip()
    if lower in mapping:
        return mapping[lower]
    # Fuzzy: check if any key is contained in value
    for key, mapped in mapping.items():
        if key in lower:
            return mapped
    return default


# ── Template helper functions ────────────────────────────────────────────────

# Mood to color grading mapping
MOOD_TO_GRADING = {
    "warm_cozy": "warm_filter",
    "cool_professional": "natural",
    "vibrant_energetic": "high_contrast",
    "muted_luxury": "desaturated",
    "natural_organic": "natural",
    "bold_contrast": "high_contrast",
}

# Export all mapping dictionaries for easy access
__all__ = [
    "normalize_value",
    "_PLATFORM_MAP",
    "_CATEGORY_MAP", 
    "_STRUCTURE_TYPE_MAP",
    "_MUSIC_GENRE_MAP",
    "_ENERGY_PROFILE_MAP",
    "_VOICE_TYPE_MAP",
    "_VOICE_TONE_MAP",
    "_SFX_FREQ_MAP",
    "_REVEAL_TIMING_MAP",
    "_DEMO_METHOD_MAP",
    "_PRICE_FRAMING_MAP",
    "_SOCIAL_PROOF_MAP",
    "_URGENCY_MAP",
    "_ASPECT_RATIO_MAP",
    "_COLOR_GRADING_MAP",
    "_BRIGHTNESS_PROFILE_MAP",
    "_TRANSITION_STYLE_MAP",
    "MOOD_TO_GRADING",
]