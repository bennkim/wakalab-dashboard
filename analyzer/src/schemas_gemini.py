"""Gemini API schemas for video analysis.

Contains all the JSON schemas used by Gemini API calls.
"""

# We need a flat response schema for Gemini, so define it inline
_RESPONSE_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "meta": {
            "type": "OBJECT",
            "properties": {
                "platform": {"type": "STRING", "enum": ["tiktok", "reels", "shorts", "ad"]},
                "duration": {"type": "NUMBER"},
                "aspect_ratio": {"type": "STRING", "enum": ["9:16", "1:1", "16:9"]},
                "category": {"type": "STRING", "enum": ["beauty", "food", "tech", "fashion", "health", "home", "finance", "education"]},
                "sub_category": {"type": "STRING"},
                "target_audience": {"type": "STRING"},
            },
            "required": ["platform", "duration", "aspect_ratio", "category", "sub_category", "target_audience"],
        },
        "structure": {
            "type": "OBJECT",
            "properties": {
                "type": {"type": "STRING", "enum": ["problem_solution", "before_after", "demo", "review", "listicle", "story", "trend_ride"]},
                "scene_sequence": {
                    "type": "ARRAY",
                    "items": {
                        "type": "OBJECT",
                        "properties": {
                            "role": {"type": "STRING"},
                            "duration": {"type": "NUMBER"},
                            "technique": {"type": "STRING"},
                        },
                        "required": ["role", "duration", "technique"],
                    },
                },
                "hook_time": {"type": "NUMBER"},
                "product_first_appear": {"type": "NUMBER"},
                "cta_start": {"type": "NUMBER"},
            },
            "required": ["type", "scene_sequence", "hook_time", "product_first_appear", "cta_start"],
        },
        "audio": {
            "type": "OBJECT",
            "properties": {
                "music": {
                    "type": "OBJECT",
                    "properties": {
                        "present": {"type": "BOOLEAN"},
                        "genre": {"type": "STRING", "enum": ["upbeat_pop", "lo_fi", "dramatic", "trending_sound", "acoustic", "edm", "none"]},
                        "energy_profile": {"type": "STRING", "enum": ["steady", "building", "drop", "calm_to_hype"]},
                        "bpm_range": {"type": "STRING"},
                        "mood_match": {"type": "STRING"},
                        "beat_sync": {"type": "STRING"},
                    },
                    "required": ["present", "genre", "energy_profile", "bpm_range", "mood_match", "beat_sync"],
                },
                "voice": {
                    "type": "OBJECT",
                    "properties": {
                        "type": {"type": "STRING", "enum": ["narration", "dialogue", "voiceover", "tts", "none"]},
                        "tone": {"type": "STRING", "enum": ["conversational", "professional", "excited", "asmr", "storytelling"]},
                        "language": {"type": "STRING"},
                        "script_summary": {"type": "STRING"},
                        "hook_line": {"type": "STRING"},
                        "cta_line": {"type": "STRING"},
                    },
                    "required": ["type", "tone", "language", "script_summary", "hook_line", "cta_line"],
                },
                "sfx": {
                    "type": "OBJECT",
                    "properties": {
                        "used": {"type": "BOOLEAN"},
                        "types": {"type": "ARRAY", "items": {"type": "STRING"}},
                        "frequency": {"type": "STRING", "enum": ["heavy", "moderate", "minimal", "none"]},
                    },
                    "required": ["used", "types", "frequency"],
                },
                "audio_visual_sync": {"type": "STRING"},
            },
            "required": ["music", "voice", "sfx", "audio_visual_sync"],
        },
        "product_strategy": {
            "type": "OBJECT",
            "properties": {
                "reveal_timing": {"type": "STRING", "enum": ["immediate", "gradual", "delayed_reveal", "teaser"]},
                "demonstration_method": {"type": "STRING", "enum": ["in_use", "comparison", "transformation", "testimonial", "spec_highlight", "unboxing"]},
                "key_benefit_shown": {"type": "STRING"},
                "price_shown": {"type": "BOOLEAN"},
                "price_framing": {"type": "STRING", "enum": ["discount", "per_day", "vs_competitor", "bundle", "none"]},
                "offer_type": {"type": "STRING"},
                "social_proof": {"type": "STRING", "enum": ["reviews", "ugc", "numbers", "celebrity", "expert", "none"]},
                "urgency_trigger": {"type": "STRING", "enum": ["time_limit", "stock_limit", "trend", "none"]},
                "brand_visibility": {
                    "type": "OBJECT",
                    "properties": {
                        "logo_shown": {"type": "BOOLEAN"},
                        "brand_color_used": {"type": "BOOLEAN"},
                        "brand_mention_count": {"type": "INTEGER"},
                    },
                    "required": ["logo_shown", "brand_color_used", "brand_mention_count"],
                },
            },
            "required": [
                "reveal_timing", "demonstration_method", "key_benefit_shown",
                "price_shown", "price_framing", "offer_type", "social_proof",
                "urgency_trigger", "brand_visibility",
            ],
        },
        "effectiveness_assessment": {
            "type": "OBJECT",
            "properties": {
                "hook_rating": {"type": "STRING"},
                "flow_rating": {"type": "STRING"},
                "message_clarity": {"type": "STRING"},
                "cta_strength": {"type": "STRING"},
                "replay_factor": {"type": "STRING"},
                "standout_elements": {"type": "ARRAY", "items": {"type": "STRING"}},
                "weak_points": {"type": "ARRAY", "items": {"type": "STRING"}},
            },
            "required": [
                "hook_rating", "flow_rating", "message_clarity",
                "cta_strength", "replay_factor", "standout_elements", "weak_points",
            ],
        },
        "text_effects": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "time": {"type": "NUMBER"},
                    "content": {"type": "STRING"},
                    "entrance": {"type": "STRING", "enum": ["fade_in", "slide_up", "slide_left", "pop", "typewriter", "cut", "none"]},
                    "exit": {"type": "STRING", "enum": ["fade_out", "slide_down", "cut", "none"]},
                    "emphasis": {"type": "STRING", "enum": ["color_highlight", "size_pulse", "shake", "glow", "underline", "none"]},
                    "sync_with": {"type": "STRING", "enum": ["voice", "beat", "cut", "independent"]},
                },
                "required": ["time", "content", "entrance", "exit", "sync_with"],
            },
        },
        "scene_roles": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "start": {"type": "NUMBER"},
                    "end": {"type": "NUMBER"},
                    "role": {"type": "STRING", "enum": ["hook", "problem", "solution", "demo", "proof", "brand_intro", "transition", "cta", "recap"]},
                    "description": {"type": "STRING"},
                },
                "required": ["start", "end", "role", "description"],
            },
        },
        "persuasion_analysis": {
            "type": "OBJECT",
            "properties": {
                "presenter": {
                    "type": "OBJECT",
                    "properties": {
                        "type": {"type": "STRING", "enum": ["founder", "reviewer", "narrator", "customer", "expert", "character", "none"]},
                        "face_shown": {"type": "BOOLEAN"},
                        "credibility_factor": {"type": "STRING"},
                    },
                    "required": ["type", "face_shown", "credibility_factor"],
                },
                "video_style": {
                    "type": "OBJECT",
                    "properties": {
                        "type": {"type": "STRING", "enum": ["pitch", "demo", "mukbang", "comparison", "vlog", "review", "info", "story", "challenge"]},
                        "sub_style": {"type": "STRING"},
                    },
                    "required": ["type", "sub_style"],
                },
                "appeal_points": {
                    "type": "ARRAY",
                    "items": {
                        "type": "OBJECT",
                        "properties": {
                            "type": {"type": "STRING", "enum": [
                                "myth_bust", "ingredient", "manufacturing", "track_record", "price",
                                "comparison", "guarantee", "origin", "feature_demo", "spec_data",
                                "design_aesthetic", "authenticity", "social_proof", "urgency",
                                "lifestyle", "nostalgia", "authority", "emotional",
                            ]},
                            "claim": {"type": "STRING"},
                            "visual_proof": {
                                "type": "OBJECT",
                                "properties": {
                                    "technique": {"type": "STRING", "enum": [
                                        "closeup", "slow_motion", "split_screen", "before_after",
                                        "text_overlay", "reaction_shot", "process_shot", "package_shot",
                                        "ingredient_shot", "location_shot", "graph_number", "none",
                                    ]},
                                    "description": {"type": "STRING"},
                                    "timestamp": {"type": "NUMBER"},
                                },
                                "required": ["technique", "description", "timestamp"],
                            },
                            "audio_sync": {"type": "STRING", "enum": [
                                "narration_sync", "text_only", "sfx_emphasis", "music_beat", "silent", "independent",
                            ]},
                            "strength": {"type": "STRING", "enum": ["strong", "moderate", "weak"]},
                            "source": {"type": "STRING", "enum": ["visual", "script"]},
                        },
                        "required": ["type", "claim", "visual_proof", "audio_sync", "strength", "source"],
                    },
                },
                "product_emphasis": {
                    "type": "OBJECT",
                    "properties": {
                        "first_appear": {"type": "NUMBER"},
                        "screen_time_ratio": {"type": "NUMBER"},
                        "hero_shots": {"type": "INTEGER"},
                        "emphasis_techniques": {
                            "type": "ARRAY",
                            "items": {"type": "STRING", "enum": [
                                "closeup", "slow_motion", "zoom_in", "spotlight",
                                "rotation", "unboxing", "size_comparison",
                                "texture_detail", "steam_sizzle", "pour_drip",
                                "before_after", "multi_angle", "ingredient_breakdown",
                                "in_use_demo", "package_focus",
                            ]},
                        },
                        "key_visual_moment": {"type": "STRING"},
                        "key_visual_timestamp": {"type": "NUMBER"},
                    },
                    "required": ["first_appear", "screen_time_ratio", "hero_shots", "emphasis_techniques", "key_visual_moment", "key_visual_timestamp"],
                },
                "primary_appeal": {"type": "STRING", "enum": [
                    "myth_bust", "ingredient", "manufacturing", "track_record", "price",
                    "comparison", "guarantee", "origin", "feature_demo", "spec_data",
                    "design_aesthetic", "authenticity", "social_proof", "urgency",
                    "lifestyle", "nostalgia", "authority", "emotional",
                ]},
                "appeal_layering": {"type": "STRING"},
                "persuasion_summary": {"type": "STRING"},
            },
            "required": ["presenter", "video_style", "appeal_points", "product_emphasis", "primary_appeal", "appeal_layering", "persuasion_summary"],
        },
    },
    "required": ["meta", "structure", "audio", "product_strategy", "effectiveness_assessment", "text_effects", "scene_roles", "persuasion_analysis"],
}

# Separate schema for script_analysis (7요소 프레임워크) — separate Gemini call to avoid schema complexity limit
_SCRIPT_ANALYSIS_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "script_analysis": {
            "type": "OBJECT",
            "properties": {
                "hook": {
                    "type": "OBJECT",
                    "properties": {
                        "text": {"type": "STRING"},
                        "time_range": {"type": "ARRAY", "items": {"type": "NUMBER"}},
                        "pattern": {"type": "STRING"},
                        "direct_experience": {"type": "BOOLEAN"},
                    },
                    "required": ["text", "time_range", "pattern", "direct_experience"],
                },
                "appeals": {
                    "type": "ARRAY",
                    "items": {
                        "type": "OBJECT",
                        "properties": {
                            "element": {"type": "STRING", "enum": [
                                "authority", "hook", "sensory_description",
                                "simplicity", "process", "social_proof", "cta",
                            ]},
                            "used": {"type": "BOOLEAN"},
                            "subtype": {"type": "STRING"},
                            "text": {"type": "STRING"},
                            "time_range": {"type": "ARRAY", "items": {"type": "NUMBER"}},
                        },
                        "required": ["element", "used", "subtype", "text", "time_range"],
                    },
                },
                "cta": {
                    "type": "OBJECT",
                    "properties": {
                        "type": {"type": "STRING"},
                        "text": {"type": "STRING"},
                        "keyword": {"type": "STRING"},
                        "time_range": {"type": "ARRAY", "items": {"type": "NUMBER"}},
                    },
                    "required": ["type", "text", "time_range"],
                },
                "flow_order": {"type": "ARRAY", "items": {"type": "STRING"}},
                "elements_used": {"type": "INTEGER"},
                "elements_total": {"type": "INTEGER"},
                "advanced_techniques": {
                    "type": "OBJECT",
                    "properties": {
                        "reversal_structure": {"type": "BOOLEAN"},
                        "connecting_endings": {"type": "BOOLEAN"},
                        "info_overload": {"type": "BOOLEAN"},
                        "target_consistency": {"type": "BOOLEAN"},
                    },
                    "required": ["reversal_structure", "connecting_endings", "info_overload", "target_consistency"],
                },
                "video_style": {"type": "STRING"},
            },
            "required": ["hook", "appeals", "cta", "flow_order", "elements_used", "elements_total", "advanced_techniques", "video_style"],
        },
    },
    "required": ["script_analysis"],
}

# Separate schema for script_alpha (α 레이어: 감정/구조/연결 기법) — separate Gemini call
_SCRIPT_ALPHA_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "script_alpha": {
            "type": "OBJECT",
            "properties": {
                "utterances": {
                    "type": "ARRAY",
                    "items": {
                        "type": "OBJECT",
                        "properties": {
                            "text": {"type": "STRING"},
                            "time_range": {"type": "ARRAY", "items": {"type": "NUMBER"}},
                            "element": {"type": "STRING"},
                            "emotion_layer": {"type": "STRING"},
                            "structure_layer": {"type": "STRING"},
                            "connection_layer": {"type": "STRING"},
                        },
                        "required": ["text", "time_range"],
                    },
                },
                "emotion_techniques": {
                    "type": "ARRAY",
                    "items": {
                        "type": "OBJECT",
                        "properties": {
                            "type": {"type": "STRING", "enum": [
                                "empathy", "fomo", "anticipation", "relief",
                                "curiosity", "pride", "nostalgia", "frustration",
                            ]},
                            "time_range": {"type": "ARRAY", "items": {"type": "NUMBER"}},
                            "trigger_text": {"type": "STRING"},
                        },
                        "required": ["type", "time_range", "trigger_text"],
                    },
                },
                "structure_techniques": {
                    "type": "ARRAY",
                    "items": {
                        "type": "OBJECT",
                        "properties": {
                            "type": {"type": "STRING", "enum": [
                                "reversal", "contrast", "repetition",
                                "info_density", "escalation", "before_after",
                                "problem_solution", "story_arc",
                            ]},
                            "time_range": {"type": "ARRAY", "items": {"type": "NUMBER"}},
                            "description": {"type": "STRING"},
                        },
                        "required": ["type", "time_range", "description"],
                    },
                },
                "connection_techniques": {
                    "type": "ARRAY",
                    "items": {
                        "type": "OBJECT",
                        "properties": {
                            "type": {"type": "STRING", "enum": [
                                "bridge_sentence", "rhythm_shift", "callback",
                                "question_answer", "pause_emphasis",
                            ]},
                            "time_range": {"type": "ARRAY", "items": {"type": "NUMBER"}},
                            "text": {"type": "STRING"},
                        },
                        "required": ["type", "time_range", "text"],
                    },
                },
            },
            "required": ["utterances", "emotion_techniques", "structure_techniques", "connection_techniques"],
        },
    },
    "required": ["script_alpha"],
}

# Separate schema for art_direction (to stay under Gemini schema complexity limit)
_ART_DIRECTION_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "art_direction": {
            "type": "OBJECT",
            "properties": {
                "tone_and_manner": {"type": "STRING"},
                "heading_font": {"type": "STRING"},
                "body_font": {"type": "STRING"},
                "font_color_system": {"type": "ARRAY", "items": {"type": "STRING"}},
                "highlight_method": {"type": "STRING"},
                "brand_colors": {"type": "ARRAY", "items": {"type": "STRING"}},
                "background_style": {"type": "STRING", "enum": [
                    "solid_color", "gradient", "image_bg", "video_bg", "transparent", "mixed",
                ]},
                "color_temperature": {"type": "STRING", "enum": ["warm", "neutral", "cool"]},
                "graphic_style": {"type": "STRING", "enum": [
                    "clean_minimal", "bold_graphic", "playful_sticker", "premium_elegant",
                    "retro_vintage", "info_graphic", "hand_drawn", "photo_real",
                ]},
                "recurring_elements": {"type": "ARRAY", "items": {"type": "STRING"}},
                "text_position_pattern": {"type": "STRING"},
                "frame_composition_rule": {"type": "STRING"},
                "visual_consistency": {"type": "STRING", "enum": ["high", "medium", "low"]},
                "style_reference": {"type": "STRING"},
            },
            "required": [
                "tone_and_manner", "heading_font", "body_font", "font_color_system",
                "highlight_method", "brand_colors", "background_style", "color_temperature",
                "graphic_style", "recurring_elements", "text_position_pattern",
                "frame_composition_rule", "visual_consistency", "style_reference",
            ],
        },
    },
    "required": ["art_direction"],
}

# Separate schema for engagement analysis (empathy, narrative, retention)
_ENGAGEMENT_SCHEMA = {
    "type": "OBJECT",
    "properties": {
        "empathy_triggers": {
            "type": "ARRAY",
            "items": {
                "type": "OBJECT",
                "properties": {
                    "trigger_type": {"type": "STRING", "enum": ["pain_empathy", "desire", "belonging", "fomo", "curiosity", "humor", "nostalgia", "fear", "pride", "relief"]},
                    "timestamp": {"type": "NUMBER"},
                    "description": {"type": "STRING"},
                    "intensity": {"type": "STRING", "enum": ["strong", "moderate", "weak"]},
                },
                "required": ["trigger_type", "timestamp", "description", "intensity"],
            },
        },
        "narrative_analysis": {
            "type": "OBJECT",
            "properties": {
                "pattern": {"type": "STRING", "enum": ["problem_solution", "reversal", "comparison", "listicle", "storytelling", "direct_pitch", "challenge", "tutorial"]},
                "tension_arc": {"type": "STRING", "enum": ["rising", "flat", "peak_valley", "steady_build", "frontloaded"]},
                "resolution_satisfaction": {"type": "STRING", "enum": ["strong", "moderate", "weak", "none"]},
                "curiosity_gap": {"type": "BOOLEAN"},
                "loop_structure": {"type": "BOOLEAN"},
            },
            "required": ["pattern", "tension_arc", "resolution_satisfaction", "curiosity_gap", "loop_structure"],
        },
        "retention_analysis": {
            "type": "OBJECT",
            "properties": {
                "hook_strength": {"type": "STRING", "enum": ["irresistible", "strong", "moderate", "weak"]},
                "drop_off_risks": {
                    "type": "ARRAY",
                    "items": {
                        "type": "OBJECT",
                        "properties": {
                            "timestamp": {"type": "NUMBER"},
                            "reason": {"type": "STRING"},
                            "severity": {"type": "STRING", "enum": ["high", "medium", "low"]},
                        },
                        "required": ["timestamp", "reason", "severity"],
                    },
                },
                "rewatch_triggers": {"type": "ARRAY", "items": {"type": "STRING"}},
                "share_triggers": {"type": "ARRAY", "items": {"type": "STRING"}},
                "comment_triggers": {"type": "ARRAY", "items": {"type": "STRING"}},
                "completion_likelihood": {"type": "STRING", "enum": ["very_high", "high", "medium", "low"]},
            },
            "required": ["hook_strength", "drop_off_risks", "rewatch_triggers", "share_triggers", "comment_triggers", "completion_likelihood"],
        },
    },
    "required": ["empathy_triggers", "narrative_analysis", "retention_analysis"],
}