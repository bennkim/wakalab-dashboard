"""Phase 4: Full video analysis via Gemini API.

Main orchestrator that coordinates video upload, analysis, and result aggregation.
Imports frame extraction and metrics calculation from separate modules.
"""

from __future__ import annotations

import asyncio
import json
from pathlib import Path

from google.genai import types

from .frame_extractor import _make_client, _resize_video, _upload_video, _aggregate_artwork_context
from .video_metrics import (
    MODEL,
    SYSTEM_INSTRUCTION,
    _build_track_supplement,
)
from .schemas_gemini import (
    _RESPONSE_SCHEMA,
    _SCRIPT_ANALYSIS_SCHEMA,
    _SCRIPT_ALPHA_SCHEMA,
    _ART_DIRECTION_SCHEMA,
    _ENGAGEMENT_SCHEMA,
)


async def analyse_video(
    video_path: str | Path,
    resolution: int = 720,
    frame_quals: list[dict] | None = None,
    narration_type: str | None = None,
    stt_transcript: str | None = None,
    product_scan: dict | None = None,
) -> dict:
    """Upload video to Gemini and get full analysis (audio, structure, product, effectiveness)."""
    client = _make_client()
    video_path = Path(video_path)

    # Resize if too large
    max_mb = 20 if resolution >= 720 else 10
    upload_path = _resize_video(video_path, max_mb=max_mb, resolution=resolution)
    is_temp = upload_path != video_path

    try:
        # Upload via File API
        uploaded_file = _upload_video(client, upload_path)

        prompt = """Analyse this shortform marketing video completely.

Return a JSON object with these sections:
1. meta: platform, duration, aspect_ratio, category, sub_category, target_audience
2. structure: type, scene_sequence (role + duration + technique for each), hook_time, product_first_appear, cta_start
3. audio: music (genre, energy, BPM, beat_sync), voice (type, tone, script_summary, hook_line, cta_line), sfx, audio_visual_sync
4. product_strategy: reveal_timing, demonstration_method, key_benefit, pricing, social_proof, urgency, brand_visibility
5. effectiveness_assessment: ratings for hook, flow, clarity, CTA, replay + standout elements + weak points
6. text_effects: list every on-screen text animation (time, content, entrance, exit, emphasis, sync_with)
7. scene_roles: list each scene's start/end time and narrative role
8. persuasion_analysis: CRITICAL — analyse the video's persuasion strategy:
   - presenter: who speaks/presents (founder/reviewer/narrator/etc.), face shown?, credibility factor
   - video_style: overall style (pitch/demo/mukbang/comparison/review/etc.)
   - appeal_points: list EVERY persuasion point with: type, specific claim, visual_proof (technique + description + timestamp), audio_sync, strength
   - product_emphasis: first_appear time, screen_time_ratio, hero_shots count, emphasis_techniques, key_visual_moment + timestamp
   - primary_appeal: the single strongest appeal type
   - appeal_layering: how appeals build on each other (in Korean)
   - persuasion_summary: 1-2 sentence summary of persuasion strategy (in Korean)

Be specific and detailed. Use Korean for script_summary, hook_line, cta_line, persuasion_summary, appeal claims, and descriptions."""

        # Inject track-specific supplement (B-4: voice/caption + style context)
        track_supplement = _build_track_supplement(
            narration_type=narration_type,
            stt_transcript=stt_transcript,
            product_scan=product_scan,
        )
        if track_supplement:
            prompt += "\n" + track_supplement

        # Inject OCR text timeline from Phase 2 frame_qual results
        if frame_quals:
            text_timeline = []
            for fq in frame_quals:
                ts = fq.get("timestamp", 0)
                texts = fq.get("text_overlay", fq.get("text_overlays", []))
                if texts:
                    items = []
                    for t in texts:
                        if isinstance(t, str):
                            items.append(t)
                        elif isinstance(t, dict):
                            items.append(t.get("content", t.get("text", str(t))))
                    if items:
                        text_timeline.append(f"  {ts:.1f}s: {' | '.join(items)}")
            if text_timeline:
                prompt += (
                    "\n\n[참고: 프레임별 OCR 텍스트 오버레이 감지 결과]\n"
                    + "\n".join(text_timeline[:60])  # limit to 60 entries
                )

        max_retries = 5
        for attempt in range(max_retries):
            try:
                response = await client.aio.models.generate_content(
                    model=MODEL,
                    contents=[
                        types.Part.from_uri(
                            file_uri=uploaded_file.uri,
                            mime_type=uploaded_file.mime_type,
                        ),
                        types.Part.from_text(text=prompt),
                    ],
                    config=types.GenerateContentConfig(
                        system_instruction=SYSTEM_INSTRUCTION,
                        response_mime_type="application/json",
                        response_schema=_RESPONSE_SCHEMA,
                        temperature=0.1,
                    ),
                )
                result = json.loads(response.text)
                break
            except Exception as e:
                wait = 2 ** attempt * 5
                if attempt < max_retries - 1:
                    print(f"  ⚠ Video analysis retry {attempt+1}/{max_retries} ({type(e).__name__}), waiting {wait}s...")
                    await asyncio.sleep(wait)
                else:
                    raise RuntimeError(f"Video analysis failed after {max_retries} retries: {e}") from e

        # Phase 4b + 4c: Art direction & Engagement analysis (parallel)
        artwork_context = _aggregate_artwork_context(frame_quals) if frame_quals else ""
        art_context_block = f"""
{artwork_context}

위 실측 데이터를 근거로 삼고, 영상을 직접 확인하여 아트 디렉션을 분석해주세요.
실측 데이터와 영상이 일치하지 않으면 영상 기준으로 판단하세요.
""" if artwork_context else ""
        art_prompt = f"""Analyse this shortform marketing video's visual identity and art direction.
{art_context_block}
Return a JSON object with art_direction containing:
- tone_and_manner: overall visual tone in Korean (e.g. '깔끔하고 신뢰감 있는 정보형')
- heading_font: primary heading font family (gothic/rounded/serif/handwritten/display)

- body_font: body/subtitle font family
- font_color_system: list of text colors used (hex)
- highlight_method: how key words are emphasized (Korean)
- brand_colors: brand/theme colors (hex list)
- background_style: solid_color/gradient/image_bg/video_bg/transparent/mixed
- color_temperature: warm/neutral/cool
- graphic_style: clean_minimal/bold_graphic/playful_sticker/premium_elegant/retro_vintage/info_graphic/hand_drawn/photo_real
- recurring_elements: repeated visual elements (Korean list)
- text_position_pattern: where text typically appears
- frame_composition_rule: layout rule in Korean
- visual_consistency: high/medium/low
- style_reference: what this style resembles in Korean"""

        engagement_prompt = """Analyse this shortform marketing video's engagement factors.

Return a JSON with:
1. empathy_triggers: emotional triggers used (pain_empathy/desire/belonging/fomo/curiosity/humor/nostalgia/fear/pride/relief) with timestamp, description (Korean), intensity
2. narrative_analysis: narrative pattern, tension arc, resolution satisfaction, curiosity gap, loop structure
3. retention_analysis: hook strength, drop-off risk points, rewatch/share/comment triggers, completion likelihood

Focus on what makes viewers FEEL, STAY, and SHARE."""

        async def _do_4b():
            for attempt in range(max_retries):
                try:
                    art_response = await client.aio.models.generate_content(
                        model=MODEL,
                        contents=[
                            types.Part.from_uri(
                                file_uri=uploaded_file.uri,
                                mime_type=uploaded_file.mime_type,
                            ),
                            types.Part.from_text(text=art_prompt),
                        ],
                        config=types.GenerateContentConfig(
                            system_instruction=SYSTEM_INSTRUCTION,
                            response_mime_type="application/json",
                            response_schema=_ART_DIRECTION_SCHEMA,
                            temperature=0.1,
                        ),
                    )
                    art_data = json.loads(art_response.text)
                    print("  ✓ Art direction complete")
                    return ("art", art_data)
                except Exception as e:
                    wait = 2 ** attempt * 5
                    if attempt < max_retries - 1:
                        print(f"  ⚠ Art direction retry {attempt+1}/{max_retries} ({type(e).__name__}), waiting {wait}s...")
                        await asyncio.sleep(wait)
                    else:
                        print(f"  ⚠ Art direction failed after {max_retries} retries, skipping: {e}")
                        return ("art", None)

        async def _do_4c():
            for attempt in range(max_retries):
                try:
                    eng_response = await client.aio.models.generate_content(
                        model=MODEL,
                        contents=[
                            types.Part.from_uri(
                                file_uri=uploaded_file.uri,
                                mime_type=uploaded_file.mime_type,
                            ),
                            types.Part.from_text(text=engagement_prompt),
                        ],
                        config=types.GenerateContentConfig(
                            system_instruction=SYSTEM_INSTRUCTION,
                            response_mime_type="application/json",
                            response_schema=_ENGAGEMENT_SCHEMA,
                            temperature=0.1,
                        ),
                    )
                    eng_data = json.loads(eng_response.text)
                    print("  ✓ Engagement analysis complete")
                    return ("eng", eng_data)
                except Exception as e:
                    wait = 2 ** attempt * 5
                    if attempt < max_retries - 1:
                        print(f"  ⚠ Engagement retry {attempt+1}/{max_retries} ({type(e).__name__}), waiting {wait}s...")
                        await asyncio.sleep(wait)
                    else:
                        print(f"  ⚠ Engagement analysis failed after {max_retries} retries, skipping: {e}")
                        return ("eng", None)

        async def _do_4d():
            """Phase 4d: Script analysis (7요소 프레임워크) — separate call."""
            script_prompt = f"""Analyse this shortform commerce video's script using the 7-element framework.

{track_supplement}

Detect which of the 7 elements are present and in what order:
1. authority (권위 부여) — credibility device (professional_job/career_years/picky_taste/celebrity_ref/backstory/life_veteran)
2. hook (감탄 훅) — first 3 seconds, direct experience emotion (직접경험감탄/행동변화형/극적반응형/사람반응형)
3. sensory_description (상황 묘사) — multi-sensory description (visual/tactile/taste/smell/auditory)
4. simplicity (간편함 어필) — lowering barriers (number_limit/one_step/time_limit/empathy)
5. process (과정 묘사) — showing making/using (optional)
6. social_proof (사회적 증거) — others' reactions, personal change
7. cta (행동 유도) — 댓글유도/공감참여/보증형/링크형

For hook: extract the actual first-3-second sentence and classify its pattern.
For each element: set used=true only if clearly present. Include the actual text from the video.
flow_order: actual sequence of elements found (e.g. ["authority","hook","sensory_description","cta"])
video_style: talking_head_commerce/brand_ad/product_demo/caption_text/asmr/comparison/other

Also detect advanced techniques: reversal_structure, connecting_endings, info_overload, target_consistency."""

            for attempt in range(max_retries):
                try:
                    sa_response = await client.aio.models.generate_content(
                        model=MODEL,
                        contents=[
                            types.Part.from_uri(
                                file_uri=uploaded_file.uri,
                                mime_type=uploaded_file.mime_type,
                            ),
                            types.Part.from_text(text=script_prompt),
                        ],
                        config=types.GenerateContentConfig(
                            system_instruction=SYSTEM_INSTRUCTION,
                            response_mime_type="application/json",
                            response_schema=_SCRIPT_ANALYSIS_SCHEMA,
                            temperature=0.1,
                        ),
                    )
                    sa_data = json.loads(sa_response.text)
                    print("  ✓ Script analysis (7요소) complete")
                    return ("script", sa_data)
                except Exception as e:
                    wait = 2 ** attempt * 5
                    if attempt < max_retries - 1:
                        print(f"  ⚠ Script analysis retry {attempt+1}/{max_retries} ({type(e).__name__}), waiting {wait}s...")
                        await asyncio.sleep(wait)
                    else:
                        print(f"  ⚠ Script analysis failed after {max_retries} retries, skipping: {e}")
                        return ("script", None)

        async def _do_4e():
            """Phase 4e: Script α layer (감정/구조/연결 기법) — separate call."""
            alpha_prompt = f"""Analyse this shortform commerce video's script techniques BEYOND the 7 persuasion elements.

{track_supplement}

Focus on HOW the script delivers its message, not WHAT it says.

1. **utterances**: Break the script into individual sentences/utterances. For each:
   - text: exact words spoken
   - time_range: [start_sec, end_sec]
   - element: which 7-element it belongs to (authority/hook/sensory_description/simplicity/process/social_proof/cta) or "none"
   - emotion_layer: what emotion technique is used (empathy/fomo/anticipation/relief/curiosity/pride/nostalgia/frustration) or empty
   - structure_layer: what structure technique is used (reversal/contrast/repetition/info_density/escalation/before_after/problem_solution/story_arc) or empty
   - connection_layer: what connection technique is used (bridge_sentence/rhythm_shift/callback/question_answer/pause_emphasis) or empty

2. **emotion_techniques**: List all emotion techniques found with time ranges and trigger text
   - empathy: "이런 적 있으시죠?" type shared experience
   - fomo: fear of missing out, urgency
   - anticipation: building curiosity/expectation
   - relief: resolving tension/anxiety
   - curiosity: making viewer want to know more
   - pride: making viewer feel smart/special
   - nostalgia: triggering memories
   - frustration: identifying pain points

3. **structure_techniques**: List all structural techniques
   - reversal: flipping expectations ("근데 이 가격이요...")
   - contrast: A vs B comparison framing
   - repetition: repeating key words/phrases for emphasis ("바삭, 더 바삭, 바삭바삭")
   - info_density: cramming many claims into short time
   - escalation: building intensity gradually
   - before_after: showing transformation
   - problem_solution: pain → product solves it
   - story_arc: narrative with beginning/middle/end

4. **connection_techniques**: List all connection/transition techniques
   - bridge_sentence: sentences linking two ideas ("그래서", "근데 더 놀라운 건")
   - rhythm_shift: sudden change in speaking pace/energy
   - callback: referencing something said earlier
   - question_answer: rhetorical or real Q&A pattern
   - pause_emphasis: strategic pause before key point

Be precise with time_ranges matching the actual video timestamps."""

            for attempt in range(max_retries):
                try:
                    alpha_response = await client.aio.models.generate_content(
                        model=MODEL,
                        contents=[
                            types.Part.from_uri(
                                file_uri=uploaded_file.uri,
                                mime_type=uploaded_file.mime_type,
                            ),
                            types.Part.from_text(text=alpha_prompt),
                        ],
                        config=types.GenerateContentConfig(
                            system_instruction=SYSTEM_INSTRUCTION,
                            response_mime_type="application/json",
                            response_schema=_SCRIPT_ALPHA_SCHEMA,
                            temperature=0.1,
                        ),
                    )
                    alpha_data = json.loads(alpha_response.text)
                    print("  ✓ Script α layer (감정/구조/연결) complete")
                    return ("alpha", alpha_data)
                except Exception as e:
                    wait = 2 ** attempt * 5
                    if attempt < max_retries - 1:
                        print(f"  ⚠ Script α retry {attempt+1}/{max_retries} ({type(e).__name__}), waiting {wait}s...")
                        await asyncio.sleep(wait)
                    else:
                        print(f"  ⚠ Script α failed after {max_retries} retries, skipping: {e}")
                        return ("alpha", None)

        print("  Analysing art direction + engagement + script + α (parallel)...")
        parallel_results = await asyncio.gather(_do_4b(), _do_4c(), _do_4d(), _do_4e(), return_exceptions=True)

        for res in parallel_results:
            if isinstance(res, Exception):
                print(f"  ⚠ Parallel task failed: {res}")
                continue
            tag, data = res
            if data is None:
                continue
            if tag == "art":
                result["art_direction"] = data.get("art_direction", data)
            elif tag == "eng":
                result["empathy_triggers"] = data.get("empathy_triggers", [])
                result["narrative_analysis"] = data.get("narrative_analysis", {})
                result["retention_analysis"] = data.get("retention_analysis", {})
            elif tag == "script":
                result["script_analysis"] = data.get("script_analysis", data)
            elif tag == "alpha":
                result["script_alpha"] = data.get("script_alpha", data)

        return result
    finally:
        # Clean up temp file
        if is_temp and upload_path.exists():
            upload_path.unlink()


def run_video_analysis(
    video_path: str | Path,
    resolution: int = 720,
    frame_quals: list[dict] | None = None,
    narration_type: str | None = None,
    stt_transcript: str | None = None,
    product_scan: dict | None = None,
) -> dict:
    """Sync wrapper for analyse_video."""
    return asyncio.run(analyse_video(
        video_path,
        resolution=resolution,
        frame_quals=frame_quals,
        narration_type=narration_type,
        stt_transcript=stt_transcript,
        product_scan=product_scan,
    ))


# Re-export main functions for backward compatibility
__all__ = ["analyse_video", "run_video_analysis"]