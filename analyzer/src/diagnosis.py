"""Phase C-9: Diagnosis engine module.

Diagnosis generation and scene analysis functionality.
"""

from __future__ import annotations

import logging
from dataclasses import dataclass, field
from typing import Optional

logger = logging.getLogger(__name__)


# ── Data classes ─────────────────────────────────────────────────────────────


@dataclass
class DimensionScore:
    """Score for one analysis dimension."""
    name: str
    name_ko: str
    value: float          # 0-100
    weight: float         # from style profile
    weighted: float = 0.0  # value * weight
    evidence: str = ""

    def to_dict(self) -> dict:
        return {
            "name": self.name,
            "name_ko": self.name_ko,
            "value": round(self.value, 1),
            "weight": round(self.weight, 2),
            "weighted": round(self.weighted, 1),
            "evidence": self.evidence,
        }


@dataclass
class DiagnosisItem:
    """A single diagnostic finding."""
    time_range: str          # e.g. "14.0-16.0s"
    severity: str            # danger, warning, info, ok
    finding: str             # what was found (Korean)
    prescription: str        # what to do about it (Korean)
    dimension: str           # which dimension triggered this
    style_context: str = ""  # why this matters for this style

    def to_dict(self) -> dict:
        return {
            "time_range": self.time_range,
            "severity": self.severity,
            "finding": self.finding,
            "prescription": self.prescription,
            "dimension": self.dimension,
            "style_context": self.style_context,
        }


@dataclass
class IntegratedDiagnosis:
    """Full 3-stage integrated analysis result."""
    # Stage 1: Classification
    category_key: str
    category_ko: str
    narration_type: str = "voice"

    # Stage 2: Dimension scores
    dimensions: list[DimensionScore] = field(default_factory=list)
    engagement_score: float = 0.0  # internal weighted sum (not shown to user)

    # Stage 3: Diagnosis items
    diagnoses: list[DiagnosisItem] = field(default_factory=list)
    scene_analyses: list[dict] = field(default_factory=list)  # per-scene analysis
    hook_analysis: dict = field(default_factory=dict)  # first 3s hook analysis
    summary: str = ""  # 1-2 sentence overall diagnosis (Korean)
    strengths: list[str] = field(default_factory=list)
    weaknesses: list[str] = field(default_factory=list)

    def to_dict(self) -> dict:
        return {
            "classification": {
                "category": self.category_key,
                "category_ko": self.category_ko,
                "narration_type": self.narration_type,
            },
            "dimensions": [d.to_dict() for d in self.dimensions],
            "engagement_score": round(self.engagement_score, 1),
            "diagnoses": [d.to_dict() for d in self.diagnoses],
            "scene_analyses": self.scene_analyses,
            "hook_analysis": self.hook_analysis,
            "summary": self.summary,
            "strengths": self.strengths,
            "weaknesses": self.weaknesses,
        }


def _generate_diagnoses(
    dimensions: list[DimensionScore],
    recipe: dict,
    profile: dict,
    stt_data: dict | None,
    caption_map: dict | None,
    duration: float,
    raw_temporal: dict | None = None,
) -> list[DiagnosisItem]:
    """Generate diagnostic items based on dimension scores and style thresholds."""
    diagnoses: list[DiagnosisItem] = []
    thresholds = profile.get("thresholds", {})
    prescriptions = profile.get("prescriptions", {})

    # Check first appeal timing
    persuasion = recipe.get("persuasion_analysis") or {}
    appeals = persuasion.get("appeal_points", [])
    first_appeal_time = None
    for a in appeals:
        vp = a.get("visual_proof", {})
        if isinstance(vp, dict) and vp.get("timestamp"):
            first_appeal_time = vp["timestamp"]
            break

    max_first = thresholds.get("first_appeal_max_sec", 3.0)
    if first_appeal_time is not None and first_appeal_time > max_first:
        rx = prescriptions.get("first_appeal_late", {})
        diagnoses.append(DiagnosisItem(
            time_range=f"0.0-{first_appeal_time:.1f}s",
            severity=rx.get("level", "warning"),
            finding=f"첫 소구가 {first_appeal_time:.1f}초에 등장 (기준: {max_first}초 이내)",
            prescription=rx.get("message", "첫 소구를 앞당기세요."),
            dimension="persuasion_density",
            style_context=f"{profile.get('format', '')} × {profile.get('intent', '')} 기준",
        ))

    # Check cut density
    if raw_temporal and "cut_rhythm" in raw_temporal:
        cut_rhythm = raw_temporal.get("cut_rhythm") or {}
    else:
        temporal = recipe.get("temporal_profile") or {}
        cut_rhythm = temporal.get("cut_rhythm") or {}
    total_cuts = cut_rhythm.get("total_cuts", 0)
    cut_density = total_cuts / max(duration, 1)

    min_cut = thresholds.get("cut_density_min", 0.15)
    max_cut = thresholds.get("cut_density_max", 1.0)

    if cut_density < min_cut:
        rx = prescriptions.get("cut_density_low", {})
        diagnoses.append(DiagnosisItem(
            time_range="전체",
            severity=rx.get("level", "warning"),
            finding=f"컷 밀도 {cut_density:.2f}/s (기준 최소: {min_cut}/s)",
            prescription=rx.get("message", "편집 속도를 올리세요."),
            dimension="edit_rhythm",
        ))
    elif cut_density > max_cut:
        rx = prescriptions.get("cut_density_high", {})
        diagnoses.append(DiagnosisItem(
            time_range="전체",
            severity=rx.get("level", "info"),
            finding=f"컷 밀도 {cut_density:.2f}/s (기준 최대: {max_cut}/s)",
            prescription=rx.get("message", "편집이 빠릅니다."),
            dimension="edit_rhythm",
        ))

    # Check appeal gaps (from dropoff analysis if available)
    dropoff = recipe.get("dropoff_analysis") or {}
    risk_zones = dropoff.get("risk_zones", [])
    max_gap = thresholds.get("appeal_gap_max_sec", 4.0)

    for zone in risk_zones:
        zone_start = zone.get("start", 0)
        zone_end = zone.get("end", 0)
        gap_duration = zone_end - zone_start
        if gap_duration >= max_gap:
            rx = prescriptions.get("appeal_gap_3s", {})
            diagnoses.append(DiagnosisItem(
                time_range=f"{zone_start:.1f}-{zone_end:.1f}s",
                severity=rx.get("level", "warning"),
                finding=f"소구 공백 {gap_duration:.1f}초 (기준: {max_gap}초 이내). 원인: {zone.get('reason', '불명')}",
                prescription=rx.get("message", "소구를 삽입하세요."),
                dimension="persuasion_density",
            ))

    # Check BGM
    audio = recipe.get("audio") or {}
    music = audio.get("music", {})
    if not music.get("present"):
        rx = prescriptions.get("no_bgm", {})
        if rx:
            diagnoses.append(DiagnosisItem(
                time_range="전체",
                severity=rx.get("level", "info"),
                finding="BGM 없음",
                prescription=rx.get("message", ""),
                dimension="audio_stimulus",
            ))

    # Check text heaviness (caption-heavy videos)
    if caption_map:
        cap_time = caption_map.get("total_caption_time", 0)
        cap_ratio = min(cap_time / max(duration, 1), 1.0)
        if cap_ratio > 0.8:
            rx = prescriptions.get("text_heavy", {})
            if rx:
                diagnoses.append(DiagnosisItem(
                    time_range="전체",
                    severity=rx.get("level", "info"),
                    finding=f"텍스트 오버레이 비율 {cap_time / duration:.0%}",
                    prescription=rx.get("message", ""),
                    dimension="information_density",
                ))

    return diagnoses


def _evaluate_scene_appeals(
    scene_index: int,
    role: str,
    appeals: list[dict],
    s_dur: float,
    s_start: float,
    duration: float,
    effective_appeals: set,
    has_transcript: bool,
) -> str:
    """Generate a concise evaluation comment for a scene's appeals."""
    if not appeals and s_dur < 0.8:
        return ""  # Very short scene, skip

    # Role expectations
    role_expectations = {
        "hook": "시청자의 즉각적인 관심을 끌어야 하는 구간",
        "demo": "제품/기능을 구체적으로 보여줘야 하는 구간",
        "proof": "주장을 뒷받침할 증거가 필요한 구간",
        "solution": "문제의 해결책을 제시해야 하는 구간",
        "cta": "행동을 유도해야 하는 구간",
        "recap": "핵심 메시지를 정리하는 구간",
        "problem": "문제/공감을 제기하는 구간",
    }

    parts = []

    # 1. No appeals
    if not appeals:
        expectation = role_expectations.get(role, "")
        if role in ("hook", "cta", "demo"):
            parts.append(f"소구 없음 — {expectation}인데 설득 포인트가 빠져있습니다.")
            if role == "cta":
                parts.append("가격, 긴급성, 보장 등 행동 유도 소구를 추가하세요.")
            elif role == "hook":
                parts.append("문제제기, 충격적 수치, 강한 감정 등 즉각적인 소구가 필요합니다.")
        else:
            parts.append(f"소구 없음 — 정보 전달이나 전환 역할의 구간입니다.")
        return " ".join(parts)

    # 2. Appeal effectiveness
    appeal_types = [a.get("type", "") for a in appeals]
    effective_count = sum(1 for t in appeal_types if t in effective_appeals)
    ineffective = [a for a in appeals if a.get("type", "") not in effective_appeals and a.get("type", "")]

    if effective_count == len(appeals) and len(appeals) >= 2:
        parts.append(f"소구 {len(appeals)}개 모두 이 스타일에 효과적인 유형입니다.")
    elif effective_count > 0:
        parts.append(f"소구 {len(appeals)}개 중 {effective_count}개가 효과적.")
        if ineffective:
            ineff_names = [a.get("type_ko", a.get("type", "")) for a in ineffective[:2]]
            parts.append(f"{', '.join(ineff_names)}은(는) 이 스타일에서 효과가 낮을 수 있습니다.")
    elif appeals:
        parts.append(f"소구 {len(appeals)}개가 있으나 스타일에 최적화된 소구 유형이 아닙니다.")

    # 3. Source diversity
    sources = [a.get("source", "") for a in appeals]
    visual_only = all(s == "visual" for s in sources if s)
    script_only = all(s == "script" for s in sources if s)
    has_both = any(s == "both" for s in sources)

    if has_both:
        parts.append("화면+음성 동시 전달(복합 소구)이 있어 설득력이 높습니다.")
    elif visual_only and has_transcript:
        parts.append("비주얼만으로 전달 — 나레이션과 연동하면 설득력이 강화됩니다.")
    elif script_only:
        parts.append("음성으로만 전달 — 화면에 텍스트/이미지 증거를 추가하면 효과적입니다.")

    # 4. Role-specific advice
    if role == "hook" and len(appeals) < 2:
        parts.append("훅 구간은 최소 2개 이상의 빠른 소구가 권장됩니다.")
    elif role == "cta":
        cta_types = {"price", "urgency", "guarantee"}
        if not any(t in cta_types for t in appeal_types):
            parts.append("CTA 구간에 가격/긴급성/보장 소구가 없습니다 — 구매 전환을 위해 추가를 권장합니다.")

    return " ".join(parts)


def _analyze_scenes(recipe: dict, profile: dict, duration: float, stt_data: dict | None = None) -> list[dict]:
    """Analyze each scene individually, generating per-scene diagnostics.

    Returns list of scene analysis dicts with:
      scene_id, time_range, role, attention, appeal_count, diagnoses[]
    """
    try:
        from .appeal_labels import appeal_ko, technique_ko, format_appeal
    except ImportError:
        # Fallback if appeal_labels module is not available
        def appeal_ko(appeal_type): return appeal_type
        def technique_ko(technique): return technique
        def format_appeal(appeal): return appeal.get("claim", "")
    
    scene_cards = recipe.get("scene_cards", [])
    if not scene_cards:
        # Fall back to scenes
        scene_cards = recipe.get("scenes", [])
    if not scene_cards:
        return []

    thresholds = profile.get("thresholds", {})
    effective_appeals = set(profile.get("effective_appeals", []))
    max_gap = thresholds.get("appeal_gap_max_sec", 4.0)

    results = []
    prev_appeal_end = 0.0  # track last appeal time for gap detection

    for i, sc in enumerate(scene_cards):
        tr = sc.get("time_range", [0, 0])
        s_start = tr[0] if isinstance(tr, list) and len(tr) >= 2 else 0
        s_end = tr[1] if isinstance(tr, list) and len(tr) >= 2 else 0
        s_dur = s_end - s_start
        role = sc.get("role", "unknown")
        attn = sc.get("attention_score") or sc.get("attention_avg", 50)

        appeals = sc.get("appeal_points", [])
        appeal_types = [a.get("type", "") for a in appeals if isinstance(a, dict)]
        text_overlays = sc.get("text_overlays", []) or sc.get("text_effects", [])

        scene_diags = []

        # 1. Low attention scene
        if isinstance(attn, (int, float)) and attn < 30 and role not in ("transition", "brand_close"):
            scene_diags.append({
                "time_range": f"{s_start:.1f}-{s_end:.1f}s",
                "severity": "warning",
                "finding": f"씬 {i+1} ({role}): 집중도 {attn}점으로 매우 낮음",
                "prescription": f"이 구간({s_start:.1f}-{s_end:.1f}s)에 시각 자극이나 소구를 추가하세요.",
                "dimension": "visual_stimulus",
                "style_context": "",
            })

        # 2. Appeal gap detection
        if appeals:
            first_appeal_time = None
            for a in appeals:
                vp = a.get("visual_proof", {}) if isinstance(a, dict) else {}
                ts = vp.get("timestamp") if isinstance(vp, dict) else None
                if ts is not None:
                    first_appeal_time = float(ts)
                    break
            if first_appeal_time is None:
                first_appeal_time = s_start

            gap = first_appeal_time - prev_appeal_end
            if gap > max_gap and i > 0:
                scene_diags.append({
                    "time_range": f"{prev_appeal_end:.1f}-{first_appeal_time:.1f}s",
                    "severity": "warning",
                    "finding": f"소구 공백 {gap:.1f}초 (씬 {i}→{i+1} 사이)",
                    "prescription": f"{prev_appeal_end:.1f}-{first_appeal_time:.1f}초 구간에 소구를 삽입하세요.",
                    "dimension": "persuasion_density",
                    "style_context": "",
                })

            # Update last appeal time
            last_ts = s_end
            for a in appeals:
                vp = a.get("visual_proof", {}) if isinstance(a, dict) else {}
                ts = vp.get("timestamp") if isinstance(vp, dict) else None
                if ts is not None:
                    last_ts = max(last_ts, float(ts))
            prev_appeal_end = last_ts
        else:
            # No appeals in this scene — check if it's long enough to matter
            if s_dur > max_gap and role not in ("transition", "brand_intro", "brand_close"):
                scene_diags.append({
                    "time_range": f"{s_start:.1f}-{s_end:.1f}s",
                    "severity": "info",
                    "finding": f"씬 {i+1} ({role}, {s_dur:.1f}초): 소구 없음",
                    "prescription": f"이 구간에 적절한 소구를 추가하면 설득력이 높아집니다.",
                    "dimension": "persuasion_density",
                    "style_context": "",
                })

        # 3. Weak appeal usage in this scene
        weak_appeals = set(profile.get("weak_appeals", []))
        used_weak = [t for t in appeal_types if t in weak_appeals]
        if used_weak:
            scene_diags.append({
                "time_range": f"{s_start:.1f}-{s_end:.1f}s",
                "severity": "info",
                "finding": f"씬 {i+1}: 이 스타일에서 약한 소구 사용 ({', '.join(used_weak)})",
                "prescription": f"더 효과적인 소구로 교체를 고려하세요: {', '.join(list(effective_appeals)[:3])}",
                "dimension": "persuasion_density",
                "style_context": "",
            })

        # 4. Long scene without visual change (stagnation risk)
        if s_dur > 5.0 and role not in ("hook", "cta"):
            scene_diags.append({
                "time_range": f"{s_start:.1f}-{s_end:.1f}s",
                "severity": "info",
                "finding": f"씬 {i+1} ({role}): {s_dur:.1f}초로 길어 정체 위험",
                "prescription": "중간에 컷 전환이나 시각 변화를 넣어 지루함을 방지하세요.",
                "dimension": "edit_rhythm",
                "style_context": "",
            })

        # Build appeal details with Korean labels and visual proof
        appeal_details = []
        for a in appeals:
            if isinstance(a, dict):
                detail = {
                    "type": a.get("type", ""),
                    "type_ko": appeal_ko(a.get("type", "")),
                    "claim": a.get("claim", ""),
                    "strength": a.get("strength", ""),
                    "formatted": format_appeal(a),
                }
                vp = a.get("visual_proof", {})
                if isinstance(vp, dict):
                    detail["technique"] = vp.get("technique", "")
                    detail["technique_ko"] = technique_ko(vp.get("technique", ""))
                    detail["visual_description"] = vp.get("description", "")
                appeal_details.append(detail)

        # Extract transcript segments from Phase 0 Soniox STT
        transcript_texts = []
        if stt_data:
            for seg in stt_data.get("segments", []):
                seg_start = seg.get("start", 0)
                seg_end = seg.get("end", 0)
                # Overlap check with scene boundaries
                if seg_end > s_start and seg_start < s_end and seg.get("text", "").strip():
                    transcript_texts.append({
                        "start": seg_start,
                        "end": seg_end,
                        "text": seg.get("text", ""),
                    })

        # Extract source from appeals
        for detail in appeal_details:
            # Find matching appeal to get source
            for a in appeals:
                if isinstance(a, dict) and a.get("type") == detail.get("type") and a.get("claim") == detail.get("claim"):
                    detail["source"] = a.get("source", "")
                    detail["timestamp"] = a.get("visual_proof", {}).get("timestamp") if isinstance(a.get("visual_proof"), dict) else None
                    break

        # Scene evaluation comment
        eval_comment = _evaluate_scene_appeals(
            scene_index=i + 1,
            role=role,
            appeals=appeal_details,
            s_dur=s_dur,
            s_start=s_start,
            duration=duration,
            effective_appeals=effective_appeals,
            has_transcript=len(transcript_texts) > 0,
        )

        results.append({
            "scene_index": i + 1,
            "time_range": f"{s_start:.1f}-{s_end:.1f}s",
            "role": role,
            "attention": attn,
            "appeal_count": len(appeals),
            "appeal_types": appeal_types,
            "appeal_types_ko": [appeal_ko(t) for t in appeal_types],
            "appeal_details": appeal_details,
            "transcript": transcript_texts,
            "text_count": len(text_overlays),
            "duration": round(s_dur, 2),
            "diagnoses": scene_diags,
            "evaluation": eval_comment,
        })

    return results


def _analyze_hook(scene_analyses: list[dict], recipe: dict, duration: float) -> dict:
    """Analyze the first 3 seconds (hook) — appeal structure, timing, verdict."""
    HOOK_WINDOW = 3.0  # seconds

    # Collect all appeals within first 3s
    hook_appeals = []
    hook_transcript = []
    hook_scenes = []

    for sa in scene_analyses:
        tr = sa.get("time_range", "0.0-0.0s")
        match = __import__("re").match(r"([\d.]+)-([\d.]+)", tr)
        if not match:
            continue
        s_start, s_end = float(match.group(1)), float(match.group(2))

        # Scene overlaps with first 3 seconds?
        if s_start >= HOOK_WINDOW:
            continue

        hook_scenes.append(sa)

        for a in (sa.get("appeal_details") or []):
            ts = a.get("timestamp")
            if ts is not None and float(ts) <= HOOK_WINDOW:
                hook_appeals.append(a)
            elif ts is None and s_start < HOOK_WINDOW:
                hook_appeals.append(a)

        for seg in (sa.get("transcript") or []):
            if seg.get("start", 0) < HOOK_WINDOW:
                hook_transcript.append(seg)

    # First appeal time
    first_appeal_time = None
    for a in hook_appeals:
        ts = a.get("timestamp")
        if ts is not None:
            if first_appeal_time is None or float(ts) < first_appeal_time:
                first_appeal_time = float(ts)

    # Appeal sequence
    appeal_sequence = []
    sorted_appeals = sorted(hook_appeals, key=lambda a: float(a.get("timestamp", 0) or 0))
    for a in sorted_appeals:
        appeal_sequence.append({
            "type": a.get("type", ""),
            "type_ko": a.get("type_ko", ""),
            "source": a.get("source", ""),
            "timestamp": a.get("timestamp"),
            "claim": a.get("claim", "")[:60],
        })

    # Hook type detection
    hook_type = "unknown"
    hook_type_ko = "미분류"
    if hook_appeals:
        first_type = sorted_appeals[0].get("type", "") if sorted_appeals else ""
        first_claim = (sorted_appeals[0].get("claim", "") if sorted_appeals else "").lower()

        if first_type == "myth_bust" or "?" in first_claim or "진짜" in first_claim:
            hook_type, hook_type_ko = "question", "질문/문제제기형"
        elif first_type == "emotional" or first_type == "nostalgia":
            hook_type, hook_type_ko = "emotion", "감정/공감형"
        elif first_type in ("price", "urgency", "guarantee"):
            hook_type, hook_type_ko = "benefit", "혜택/긴급형"
        elif first_type in ("spec_data", "track_record", "social_proof"):
            hook_type, hook_type_ko = "proof", "증거/수치형"
        elif first_type in ("feature_demo", "ingredient", "manufacturing"):
            hook_type, hook_type_ko = "demo", "시연/소개형"
        else:
            hook_type, hook_type_ko = "visual", "비주얼 임팩트형"

    # Source breakdown
    visual_count = sum(1 for a in hook_appeals if a.get("source") == "visual")
    script_count = sum(1 for a in hook_appeals if a.get("source") == "script")
    both_count = sum(1 for a in hook_appeals if a.get("source") == "both")

    # Verdict
    verdict = "weak"
    verdict_ko = "⚠️ 약함"
    verdict_detail = ""

    if len(hook_appeals) >= 3 and first_appeal_time is not None and first_appeal_time <= 1.0:
        verdict = "strong"
        verdict_ko = "🟢 강력"
        verdict_detail = f"1초 내 첫 소구, 3초 내 {len(hook_appeals)}개 소구로 강력하게 시청자를 잡습니다."
    elif len(hook_appeals) >= 2 and first_appeal_time is not None and first_appeal_time <= 2.0:
        verdict = "good"
        verdict_ko = "🟡 양호"
        verdict_detail = f"2초 내 첫 소구, {len(hook_appeals)}개 소구. 충분하지만 더 빠른 어필이 가능합니다."
    elif len(hook_appeals) >= 1:
        verdict = "moderate"
        verdict_ko = "🟡 보통"
        verdict_detail = f"3초 내 {len(hook_appeals)}개 소구. 첫 소구가 {first_appeal_time:.1f}초로 다소 늦습니다."
    else:
        verdict_detail = "3초 내 감지된 소구가 없습니다. 훅 구간에 강력한 소구를 추가하세요."

    # Product visibility in first 3s
    product_first = recipe.get("persuasion_analysis", {}).get("product_emphasis", {}).get("first_appear")
    product_in_hook = product_first is not None and float(product_first) <= HOOK_WINDOW

    return {
        "window_sec": HOOK_WINDOW,
        "appeal_count": len(hook_appeals),
        "first_appeal_time": first_appeal_time,
        "appeal_sequence": appeal_sequence,
        "hook_type": hook_type,
        "hook_type_ko": hook_type_ko,
        "source_breakdown": {
            "visual": visual_count,
            "script": script_count,
            "both": both_count,
        },
        "product_in_hook": product_in_hook,
        "product_first_appear": float(product_first) if product_first is not None else None,
        "transcript": hook_transcript,
        "verdict": verdict,
        "verdict_ko": verdict_ko,
        "verdict_detail": verdict_detail,
    }


def generate_diagnosis(
    recipe: dict,
    dimensions: list[DimensionScore],
    profile: dict,
    stt_data: dict | None,
    caption_map: dict | None,
    duration: float,
    category_key: str,
    category_ko: str,
    narration_type: str,
    raw_temporal: dict | None = None,
) -> IntegratedDiagnosis:
    """Generate integrated diagnosis from calculated dimensions.
    
    Returns complete IntegratedDiagnosis object.
    """
    # Calculate engagement score
    engagement = sum(d.weighted for d in dimensions)
    
    # Generate diagnoses
    diagnoses = _generate_diagnoses(dimensions, recipe, profile, stt_data, caption_map, duration, raw_temporal=raw_temporal)

    # Scene-level analysis
    scene_analyses = _analyze_scenes(recipe, profile, duration, stt_data=stt_data)
    # Merge scene-level diagnoses into main list
    for sa in scene_analyses:
        for dx in sa.get("diagnoses", []):
            diagnoses.append(DiagnosisItem(**dx))

    # Hook analysis (first 3 seconds)
    hook_analysis = _analyze_hook(scene_analyses, recipe, duration)

    # Strip per-scene diagnoses from scene_analyses (avoid duplication in output)
    scene_analyses_clean = []
    for sa in scene_analyses:
        sa_copy = {k: v for k, v in sa.items() if k != "diagnoses"}
        sa_copy["diagnosis_count"] = len(sa.get("diagnoses", []))
        scene_analyses_clean.append(sa_copy)

    # Generate summary
    strengths = []
    weaknesses = []
    for d in dimensions:
        if d.value >= 70:
            strengths.append(f"{d.name_ko} 우수 ({d.value:.0f}점)")
        elif d.value < 40:
            weaknesses.append(f"{d.name_ko} 부족 ({d.value:.0f}점)")

    danger_count = sum(1 for dx in diagnoses if dx.severity == "danger")
    warning_count = sum(1 for dx in diagnoses if dx.severity == "warning")

    if danger_count > 0:
        summary = f"{category_ko} 카테고리 영상으로, 즉시 개선이 필요한 위험 요소가 {danger_count}건 발견되었습니다."
    elif warning_count > 0:
        summary = f"{category_ko} 카테고리 영상으로, {warning_count}건의 개선 포인트가 있습니다."
    else:
        summary = f"{category_ko} 카테고리 영상으로, 전반적으로 양호합니다."

    if strengths:
        summary += f" 강점: {', '.join(strengths[:2])}."

    return IntegratedDiagnosis(
        category_key=category_key,
        category_ko=category_ko,
        narration_type=narration_type,
        dimensions=dimensions,
        engagement_score=engagement,
        diagnoses=diagnoses,
        scene_analyses=scene_analyses_clean,
        hook_analysis=hook_analysis,
        summary=summary,
        strengths=strengths,
        weaknesses=weaknesses,
    )