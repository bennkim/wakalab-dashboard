"""Pipeline execution logic for video analysis.

Contains all the phase runner functions and pipeline orchestration logic
that was previously in main.py. The CLI interface remains in main.py.
"""

from __future__ import annotations

import asyncio
import json
import sys
import time
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor, as_completed

from dotenv import load_dotenv

load_dotenv()

from .stt_extractor import run_stt_extraction, STTResult
from .product_scanner import scan_product, ProductScanResult
from .caption_mapper import build_caption_map, caption_map_to_dict
from .integrated_analyzer import run_integrated_analysis
from .prescription_engine import generate_prescriptions
from .marketer_judge import run_marketer_judge
from .frame_extractor import extract_frames
from .frame_quant import analyse_frame as analyse_frame_quant
from .frame_qual import analyse_frames_qual
from .temporal_analyzer import run_temporal_analysis
from .scene_aggregator import aggregate_scenes
from .scene_merger import merge_analysis
from .video_analyzer import run_video_analysis
from .recipe_builder import build_recipe
from .schemas import FrameAnalysis, FrameQual, FrameQuant, Scene, TemporalAnalysis


def _resolve_output_dir(output_base: str, video_path: str) -> tuple[Path, str]:
    """Resolve output directory: output/<video_name>/

    Guards against double-nesting: if output_base already ends with video_name,
    don't append it again (e.g. output/sample2 + sample2 → output/sample2, not output/sample2/sample2).
    """
    video_name = Path(video_path).stem
    base = Path(output_base)
    if base.name == video_name:
        out = base
    else:
        out = base / video_name
    out.mkdir(parents=True, exist_ok=True)
    return out, video_name


def run_phase_1_2(video_path: str, output_dir: str, quant_only: bool, resolution: int = 720) -> None:
    """Run Phase 1 (frame_quant) + Phase 2 (frame_qual)."""
    out, video_name = _resolve_output_dir(output_dir, video_path)

    # ── Phase 0: Frame extraction ────────────────────────────────────────
    print(f"[Phase 0] Extracting frames at 2fps from {video_path} ({resolution}p) ...")
    t0 = time.perf_counter()
    frames = extract_frames(video_path, max_dimension=resolution)
    print(f"          → {len(frames)} frames extracted ({time.perf_counter() - t0:.1f}s)")

    if not frames:
        print("No frames extracted. Check the video file.")
        sys.exit(1)

    # ── Phase 1: frame_quant (OpenCV) ────────────────────────────────────
    print(f"[Phase 1] Running frame_quant (OpenCV) ...")
    t0 = time.perf_counter()
    quants = []
    for i, frame in enumerate(frames):
        prev_bgr = frames[i - 1].image if i > 0 else None
        q = analyse_frame_quant(frame.image, frame.timestamp, prev_bgr)
        quants.append(q)
    print(f"          → done ({time.perf_counter() - t0:.1f}s)")

    # Save quant results
    quant_path = out / f"{video_name}_frame_quant.json"
    quant_data = [q.model_dump() for q in quants]
    quant_path.write_text(json.dumps(quant_data, indent=2, ensure_ascii=False))
    print(f"          → saved to {quant_path}")

    if quant_only:
        print("Quant-only mode. Skipping Phase 2.")
        return

    # ── Phase 2: frame_qual (Gemini Flash) ───────────────────────────────
    print(f"[Phase 2] Running frame_qual (Gemini 2.0 Flash) ...")
    t0 = time.perf_counter()
    jpeg_frames = [(f.timestamp, f.jpeg_bytes) for f in frames]

    quals = asyncio.run(analyse_frames_qual(jpeg_frames, quants))
    print(f"          → done ({time.perf_counter() - t0:.1f}s)")

    # Save qual results
    qual_path = out / f"{video_name}_frame_qual.json"
    qual_data = [q.model_dump() for q in quals]
    qual_path.write_text(json.dumps(qual_data, indent=2, ensure_ascii=False))
    print(f"          → saved to {qual_path}")

    # Save combined results
    combined = [
        FrameAnalysis(quant=q, qual=ql).model_dump()
        for q, ql in zip(quants, quals)
    ]
    combined_path = out / f"{video_name}_frames.json"
    combined_path.write_text(json.dumps(combined, indent=2, ensure_ascii=False))
    print(f"          → combined saved to {combined_path}")


def run_phase_2_5(output_dir: str, video_path: str) -> TemporalAnalysis:
    """Run Phase 2.5: temporal analysis on existing frame data (no API calls)."""
    out, video_name = _resolve_output_dir(output_dir, video_path)

    quant_path = out / f"{video_name}_frame_quant.json"
    qual_path = out / f"{video_name}_frame_qual.json"

    quants = [FrameQuant.model_validate(d) for d in json.loads(quant_path.read_text())]
    quals = [FrameQual.model_validate(d) for d in json.loads(qual_path.read_text())]

    # Load SceneDetect cut_timestamps if available
    sd_cut_timestamps = None
    sd_path = out / f"{video_name}_scene_detect.json"
    if sd_path.exists():
        sd_data = json.loads(sd_path.read_text())
        sd_cut_timestamps = sd_data.get("cut_timestamps")
        if sd_cut_timestamps:
            print(f"[Phase 2.5] Using SceneDetect cuts: {len(sd_cut_timestamps)} cuts")

    print(f"[Phase 2.5] Running temporal analysis (local, no API) ...")
    t0 = time.perf_counter()
    temporal = run_temporal_analysis(quants, quals, cut_timestamps=sd_cut_timestamps)
    elapsed = time.perf_counter() - t0
    print(f"            → done ({elapsed:.1f}s)")
    print(f"            → attention: {temporal.attention_curve.attention_arc}, "
          f"cuts: {temporal.cut_rhythm.total_cuts}, "
          f"transitions: {temporal.transition_texture.dominant_type}")

    # Save temporal analysis
    temporal_path = out / f"{video_name}_temporal.json"
    temporal_path.write_text(
        json.dumps(temporal.model_dump(), indent=2, ensure_ascii=False)
    )
    print(f"            → saved to {temporal_path}")

    return temporal


def run_phase_3(
    output_dir: str,
    video_path: str,
    temporal: TemporalAnalysis | None = None,
) -> list[Scene]:
    """Run Phase 3: scene aggregator — pure local, no API calls."""
    out, video_name = _resolve_output_dir(output_dir, video_path)

    # Load frame data
    quant_path = out / f"{video_name}_frame_quant.json"
    qual_path = out / f"{video_name}_frame_qual.json"
    quants = [FrameQuant.model_validate(d) for d in json.loads(quant_path.read_text())]
    quals = [FrameQual.model_validate(d) for d in json.loads(qual_path.read_text())]

    # Load temporal if not provided but exists on disk
    if temporal is None:
        temporal_path = out / f"{video_name}_temporal.json"
        if temporal_path.exists():
            temporal = TemporalAnalysis.model_validate(
                json.loads(temporal_path.read_text())
            )

    # Load PySceneDetect boundaries if available
    scene_boundaries = None
    sd_path = out / f"{video_name}_scene_detect.json"
    if sd_path.exists():
        sd_data = json.loads(sd_path.read_text())
        scene_boundaries = [tuple(b) for b in sd_data.get("boundaries", [])]

    print(f"[Phase 3] Running scene aggregator (local, no API) ...")
    t0 = time.perf_counter()
    scenes = aggregate_scenes(quants, quals, temporal=temporal, scene_boundaries=scene_boundaries)
    print(f"          → {len(scenes)} scenes aggregated ({time.perf_counter() - t0:.1f}s)")

    # Save aggregated scenes
    scenes_path = out / f"{video_name}_scenes.json"
    scenes_data = [s.model_dump() for s in scenes]
    scenes_path.write_text(json.dumps(scenes_data, indent=2, ensure_ascii=False))
    print(f"          → saved to {scenes_path}")

    return scenes


def run_phase_4(
    video_path: str,
    output_dir: str,
    resolution: int = 720,
    frame_quals: list[dict] | None = None,
    narration_type: str | None = None,
    stt_transcript: str | None = None,
    product_scan: dict | None = None,
) -> dict:
    """Run Phase 4: full video analysis via Gemini."""
    out, video_name = _resolve_output_dir(output_dir, video_path)

    track_label = f", track={narration_type}" if narration_type else ""
    cat_label = ""
    if product_scan:
        cat_label = f", category={product_scan.get('category', '?')}"
    print(f"[Phase 4] Running video analysis (Gemini, full video upload, {resolution}p{track_label}{cat_label}) ...")
    if frame_quals:
        text_count = sum(1 for fq in frame_quals if fq.get("text_overlay") or fq.get("text_overlays"))
        print(f"          (OCR context: {text_count}/{len(frame_quals)} frames with text)")
    t0 = time.perf_counter()
    analysis = run_video_analysis(
        video_path, resolution=resolution, frame_quals=frame_quals,
        narration_type=narration_type, stt_transcript=stt_transcript,
        product_scan=product_scan,
    )
    print(f"          → done ({time.perf_counter() - t0:.1f}s)")

    # Save analysis
    analysis_path = out / f"{video_name}_video_analysis.json"
    analysis_path.write_text(json.dumps(analysis, indent=2, ensure_ascii=False))
    print(f"          → saved to {analysis_path}")

    return analysis


def run_phase_5(
    output_dir: str,
    video_path: str,
    scenes: list[Scene] | None = None,
    video_analysis: dict | None = None,
) -> list[Scene]:
    """Run Phase 5: merge Phase 3 aggregated scenes + Phase 4 video analysis (local)."""
    out, video_name = _resolve_output_dir(output_dir, video_path)

    # Load aggregated scenes if not provided
    if scenes is None:
        scenes_path = out / f"{video_name}_scenes.json"
        scenes_data = json.loads(scenes_path.read_text())
        scenes = [Scene.model_validate(s) for s in scenes_data]

    # Load video analysis if not provided
    if video_analysis is None:
        analysis_path = out / f"{video_name}_video_analysis.json"
        video_analysis = json.loads(analysis_path.read_text())

    # Load PySceneDetect boundaries if available
    scene_boundaries = None
    sd_path = out / f"{video_name}_scene_detect.json"
    if sd_path.exists():
        sd_data = json.loads(sd_path.read_text())
        scene_boundaries = [tuple(b) for b in sd_data.get("boundaries", [])]

    print(f"[Phase 5] Merging scene data + video analysis (local, no API) ...")
    t0 = time.perf_counter()
    merged_scenes = merge_analysis(scenes, video_analysis, scene_boundaries=scene_boundaries)
    print(f"          → {len(merged_scenes)} scenes merged ({time.perf_counter() - t0:.1f}s)")

    # Save merged scenes (overwrites Phase 3 output with enriched data)
    scenes_path = out / f"{video_name}_scenes.json"
    scenes_data = [s.model_dump() for s in merged_scenes]
    scenes_path.write_text(json.dumps(scenes_data, indent=2, ensure_ascii=False))
    print(f"          → saved to {scenes_path}")

    return merged_scenes


def run_phase_6(
    output_dir: str,
    video_path: str,
    scenes: list[Scene] | None = None,
    video_analysis: dict | None = None,
    temporal: TemporalAnalysis | None = None,
    product_data: dict | None = None,
) -> None:
    """Run Phase 6: recipe builder — merge Track 1 + Track 2 + temporal."""
    out, video_name = _resolve_output_dir(output_dir, video_path)

    # Load scenes if not provided
    if scenes is None:
        scenes_path = out / f"{video_name}_scenes.json"
        scenes_data = json.loads(scenes_path.read_text())
        scenes = [Scene.model_validate(s) for s in scenes_data]

    # Load video analysis if not provided
    if video_analysis is None:
        analysis_path = out / f"{video_name}_video_analysis.json"
        video_analysis = json.loads(analysis_path.read_text())

    # Load frame_quant and frame_qual for accurate aggregation
    quants = None
    quals = None
    quant_path = out / f"{video_name}_frame_quant.json"
    qual_path = out / f"{video_name}_frame_qual.json"
    if quant_path.exists():
        quants = [FrameQuant.model_validate(d) for d in json.loads(quant_path.read_text())]
    if qual_path.exists():
        quals = [FrameQual.model_validate(d) for d in json.loads(qual_path.read_text())]

    # Load temporal analysis if not provided
    if temporal is None:
        temporal_path = out / f"{video_name}_temporal.json"
        if temporal_path.exists():
            temporal = TemporalAnalysis.model_validate(
                json.loads(temporal_path.read_text())
            )

    # Load product_info if not provided
    if product_data is None:
        product_path = out / f"{video_name}_product.json"
        if product_path.exists():
            product_data = json.loads(product_path.read_text())

    print(f"[Phase 6] Building video recipe ...")
    t0 = time.perf_counter()
    recipe = build_recipe(scenes, video_analysis, quants=quants, quals=quals, temporal=temporal, product_info=product_data)
    print(f"          → done ({time.perf_counter() - t0:.1f}s)")

    # Save recipe (inject engagement data from Phase 4c + script analysis from Phase 4d)
    recipe_dict = recipe.model_dump()
    for key in ("empathy_triggers", "narrative_analysis", "retention_analysis", "script_analysis", "script_alpha"):
        if key in video_analysis:
            recipe_dict[key] = video_analysis[key]
    recipe_path = out / f"{video_name}_video_recipe.json"
    recipe_path.write_text(
        json.dumps({"video_recipe": recipe_dict}, indent=2, ensure_ascii=False)
    )
    print(f"          → saved to {recipe_path}")
    print(f"\n✅ Full pipeline complete! Recipe: {recipe_path}")


def run_phase_0(video_path: str, output_dir: str) -> STTResult:
    """Run Phase 0: STT extraction via Soniox + narration type detection."""
    out, video_name = _resolve_output_dir(output_dir, video_path)

    print(f"[Phase 0] Running STT extraction (Soniox) ...")
    t0 = time.perf_counter()
    stt_result = run_stt_extraction(video_path)
    elapsed = time.perf_counter() - t0
    print(f"          → narration_type: {stt_result.narration_type}")
    print(f"          → {len(stt_result.segments)} segments, {stt_result.total_speech_sec:.1f}s speech ({elapsed:.1f}s)")

    # Save STT result
    stt_path = out / f"{video_name}_stt.json"
    stt_path.write_text(json.dumps(stt_result.to_dict(), indent=2, ensure_ascii=False))
    print(f"          → saved to {stt_path}")

    return stt_result


def run_phase_0_1(video_path: str, output_dir: str) -> ProductScanResult:
    """Run Phase 0.1: Product scanning."""
    out, video_name = _resolve_output_dir(output_dir, video_path)
    print(f"[Phase 0.1] Scanning product & category ...")
    t0 = time.perf_counter()
    result = scan_product(video_path)
    elapsed = time.perf_counter() - t0
    print(f"            → category: {result.category} ({result.category_ko})")
    if result.product_name:
        print(f"            → product: {result.product_name}")
    print(f"            → is_marketing: {result.is_marketing_video}")
    print(f"            → ({elapsed:.1f}s)")

    product_path = out / f"{video_name}_product.json"
    product_path.write_text(json.dumps(result.to_dict(), indent=2, ensure_ascii=False))
    print(f"            → saved to {product_path}")
    return result


def run_phase_7(
    output_dir: str,
    video_path: str,
    stt_data: dict | None = None,
    product_data: dict | None = None,
    product_name: str = "",
    product_category: str = "",
    product_key_factors: str = "",
) -> None:
    """Run Phase 7: Caption mapping + Integrated analysis + Prescriptions + Marketer Judge."""
    out, video_name = _resolve_output_dir(output_dir, video_path)

    # Load recipe
    recipe_path = out / f"{video_name}_video_recipe.json"
    if not recipe_path.exists():
        print(f"[Phase 7] ⚠️  Recipe 없음 ({recipe_path.name}). Phase 6을 먼저 실행하세요.")
        return
    recipe_data = json.loads(recipe_path.read_text())
    recipe = recipe_data.get("video_recipe", recipe_data)

    # Load STT/Style from disk if not provided
    if stt_data is None:
        stt_path = out / f"{video_name}_stt.json"
        if stt_path.exists():
            stt_data = json.loads(stt_path.read_text())
    if product_data is None:
        product_path = out / f"{video_name}_product.json"
        if product_path.exists():
            product_data = json.loads(product_path.read_text())
        else:
            # Backward compat: try old style.json
            style_path = out / f"{video_name}_style.json"
            if style_path.exists():
                product_data = json.loads(style_path.read_text())

    t0 = time.perf_counter()

    # C-8: Caption mapping
    print(f"[Phase 7] Building caption map ...")
    qual_path = out / f"{video_name}_frame_qual.json"
    cap_map = None
    if qual_path.exists():
        frame_quals = json.loads(qual_path.read_text())
        events = build_caption_map(frame_quals)
        cap_map = caption_map_to_dict(events)
        cap_path = out / f"{video_name}_caption_map.json"
        cap_path.write_text(json.dumps(cap_map, indent=2, ensure_ascii=False))
        print(f"           → {cap_map['caption_count']} caption events → {cap_path.name}")
    else:
        print(f"           → frame_qual 없음, 캡션 매핑 스킵")

    # Load raw temporal for dimension calculations
    temporal_path = out / f"{video_name}_temporal.json"
    raw_temporal = None
    if temporal_path.exists():
        raw_temporal = json.loads(temporal_path.read_text())

    # C-9: 3-axis diagnosis (replaces integrated_analyzer)
    print(f"[Phase 7] Running 3-axis diagnosis ...")
    from .diagnosis_engine import run_diagnosis

    # Load appeal structure
    appeal_struct_path = out / f"{video_name}_appeal_structure.json"
    appeal_structure = {}
    if appeal_struct_path.exists():
        appeal_structure = json.loads(appeal_struct_path.read_text())

    diagnosis_result = run_diagnosis(
        appeal_structure=appeal_structure,
        product_info=product_data or {},
        recipe=recipe,
        stt_data=stt_data,
        caption_map=cap_map,
    )
    diag_path = out / f"{video_name}_diagnosis.json"
    diag_path.write_text(json.dumps(diagnosis_result, indent=2, ensure_ascii=False))
    print(f"           → overall_score={diagnosis_result['overall_score']}, {len(diagnosis_result['axes'])} axes")
    print(f"           → {diag_path.name}")

    # C-10: Prescriptions
    print(f"[Phase 7] Generating prescriptions ...")
    from .style_profiles import get_category_profile
    category_key = (product_data or {}).get("category", "general")
    profile = get_category_profile(category_key)

    rx_report = generate_prescriptions(
        recipe_data, profile, diagnosis=diagnosis_result,
        appeal_structure=appeal_structure, stt_data=stt_data,
        caption_map=cap_map, video_name=video_name,
    )
    rx_path = out / f"{video_name}_prescriptions.json"
    rx_path.write_text(json.dumps(rx_report.to_dict(), indent=2, ensure_ascii=False))
    elapsed = time.perf_counter() - t0
    print(f"           → {rx_report.total_prescriptions} prescriptions "
          f"(🔴{rx_report.danger_count} ⚠️{rx_report.warning_count})")
    if rx_report.top_3_actions:
        print(f"           → Top 3:")
        for i, action in enumerate(rx_report.top_3_actions, 1):
            print(f"             {i}. {action[:80]}")
    print(f"           → {rx_path.name} ({elapsed:.1f}s)")

    # Phase 7b: Marketer Judge (Gemini-powered verdict)
    print(f"\n[Phase 7b] Running Marketer Judge (Gemini) ...")
    frame_quals = None
    if qual_path.exists():
        frame_quals = json.loads(qual_path.read_text())

    verdict = run_marketer_judge(
        recipe=recipe_data,
        diagnosis=diagnosis_result,
        frame_quals=frame_quals,
        stt_data=stt_data,
        style_data=product_data,
        caption_map=cap_map,
        raw_temporal=raw_temporal,
        product_name=product_name,
        product_category=product_category,
        product_key_factors=product_key_factors,
    )
    verdict_path = out / f"{video_name}_verdict.json"
    verdict_path.write_text(json.dumps(verdict.to_dict(), indent=2, ensure_ascii=False))
    verdict_md_path = out / f"{video_name}_verdict.md"
    verdict_md_path.write_text(verdict.full_markdown)
    print(f"           → Verdict: {verdict.verdict}")
    print(f"           → {verdict_path.name}, {verdict_md_path.name}")


def run_full_pipeline(video_path: str, output_dir: str, resolution: int = 720, product_name: str = "", product_category: str = "") -> None:
    """Run all phases end-to-end."""
    from .scene_detect import detect_scenes

    out, video_name = _resolve_output_dir(output_dir, video_path)

    # ── Parallel Phase 0 + 0.1 + 0.5 + frame extraction ──────────────────
    print(f"\n{'='*60}")
    print(f"[Parallel] Phase 0 (STT) + 0.1 (Style) + 0.5 (SceneDetect) + Frame extraction")
    print(f"{'='*60}")
    t_parallel = time.perf_counter()

    stt_result = None
    product_scan = None
    scene_boundaries = None
    cut_timestamps = None
    frames = None
    quants_early = None
    parallel_errors = []

    def _do_stt():
        return run_phase_0(video_path, output_dir)

    def _do_product_scan():
        return run_phase_0_1(video_path, output_dir)

    def _do_scene_detect():
        print(f"[Phase 0.5] Running PySceneDetect (original video, full fps) ...")
        t0 = time.perf_counter()
        sb, ct = detect_scenes(str(video_path))
        elapsed = time.perf_counter() - t0
        print(f"            → {len(sb)} scenes, {len(ct)} cuts ({elapsed:.1f}s)")
        sd_path = out / f"{video_name}_scene_detect.json"
        sd_path.write_text(json.dumps({
            "boundaries": sb,
            "cut_timestamps": ct,
        }, indent=2))
        print(f"            → saved to {sd_path}")
        return sb, ct

    def _do_frames():
        print(f"[Phase 0+1] Extracting frames at 2fps ({resolution}p) + quant ...")
        t0 = time.perf_counter()
        _frames = extract_frames(video_path, max_dimension=resolution)
        print(f"            → {len(_frames)} frames extracted ({time.perf_counter() - t0:.1f}s)")

        # Phase 1: quant (OpenCV) — runs in same thread, no API calls
        t1 = time.perf_counter()
        quants = []
        for i, frame in enumerate(_frames):
            prev_bgr = _frames[i - 1].image if i > 0 else None
            q = analyse_frame_quant(frame.image, frame.timestamp, prev_bgr)
            quants.append(q)
        print(f"[Phase 1]   → quant done ({time.perf_counter() - t1:.1f}s)")

        # Save quant
        quant_path = out / f"{video_name}_frame_quant.json"
        quant_path.write_text(json.dumps([q.model_dump() for q in quants], indent=2, ensure_ascii=False))
        return _frames, quants

    with ThreadPoolExecutor(max_workers=4) as executor:
        fut_stt = executor.submit(_do_stt)
        fut_style = executor.submit(_do_product_scan)
        fut_sd = executor.submit(_do_scene_detect)
        fut_frames = executor.submit(_do_frames)

        for fut in as_completed([fut_stt, fut_style, fut_sd, fut_frames]):
            try:
                if fut is fut_stt:
                    stt_result = fut.result()
                    if stt_result.narration_type == "silent" and not stt_result.segments:
                        print("  ℹ️  STT: 음성 없음 (silent). 캡션 트랙으로 분석합니다.")
                elif fut is fut_style:
                    product_scan = fut.result()
                    if product_scan.category_confidence == 0.0:
                        print("  ⚠️  제품 스캔 신뢰도 0%. 결과를 확인하세요.")
                elif fut is fut_sd:
                    scene_boundaries, cut_timestamps = fut.result()
                elif fut is fut_frames:
                    frames, quants_early = fut.result()
            except Exception as e:
                parallel_errors.append(str(e))
                print(f"  ❌ Parallel task error: {e}")

    if parallel_errors:
        raise RuntimeError(f"Parallel phase failures: {'; '.join(parallel_errors)}")

    elapsed_parallel = time.perf_counter() - t_parallel
    print(f"\n[Parallel] All done in {elapsed_parallel:.1f}s (was sequential before)")
    print(f"{'='*60}\n")

    # ── Phase 2 + Phase 4: 병렬 실행 (둘 다 Gemini API 호출, 서로 독립적) ───
    print(f"\n{'='*60}")
    print(f"[Parallel] Phase 2 (frame_qual) + Phase 4 (video analysis) — 동시 실행")
    print(f"{'='*60}")
    t_phase24 = time.perf_counter()

    quals = None
    video_analysis = None
    phase24_errors = []

    def _do_phase2():
        """Phase 2: frame_qual (Gemini Flash) — 프레임별 OCR + 어필 분석"""
        print(f"[Phase 2] Running frame_qual (Gemini Flash) ...")
        _t0 = time.perf_counter()
        _jpeg_frames = [(f.timestamp, f.jpeg_bytes) for f in frames]
        _quals = asyncio.run(analyse_frames_qual(_jpeg_frames, quants_early))
        print(f"[Phase 2] → done ({time.perf_counter() - _t0:.1f}s)")

        # Save qual + combined
        _qual_path = out / f"{video_name}_frame_qual.json"
        _qual_data = [q.model_dump() for q in _quals]
        _qual_path.write_text(json.dumps(_qual_data, indent=2, ensure_ascii=False))

        _combined = [
            FrameAnalysis(quant=q, qual=ql).model_dump()
            for q, ql in zip(quants_early, _quals)
        ]
        _combined_path = out / f"{video_name}_frames.json"
        _combined_path.write_text(json.dumps(_combined, indent=2, ensure_ascii=False))
        return _quals

    def _do_phase4():
        """Phase 4: video analysis (Gemini) — 풀영상 업로드 분석 (frame_qual 없이 실행)"""
        return run_phase_4(
            video_path, output_dir, resolution=resolution, frame_quals=None,
            narration_type=stt_result.narration_type,
            stt_transcript=stt_result.full_transcript,
            product_scan=product_scan.to_dict(),
        )

    with ThreadPoolExecutor(max_workers=2) as executor:
        fut_p2 = executor.submit(_do_phase2)
        fut_p4 = executor.submit(_do_phase4)

        for fut in as_completed([fut_p2, fut_p4]):
            try:
                if fut is fut_p2:
                    quals = fut.result()
                elif fut is fut_p4:
                    video_analysis = fut.result()
            except Exception as e:
                phase24_errors.append(str(e))
                print(f"  ❌ Phase 2/4 error: {e}")

    if phase24_errors:
        print(f"  ⚠️ Phase 2/4 had errors (continuing with available data): {'; '.join(phase24_errors)}")
        # Don't crash — continue with whatever data we have
        if quals is None:
            quals = []
        if video_analysis is None:
            video_analysis = {}

    elapsed_phase24 = time.perf_counter() - t_phase24
    print(f"\n[Parallel] Phase 2+4 done in {elapsed_phase24:.1f}s (was sequential ~{elapsed_phase24*1.7:.0f}s before)")
    print(f"{'='*60}\n")

    # Phase 2.5: temporal analysis (local, no API)
    temporal = run_phase_2_5(output_dir, video_path)

    # Phase 3: scene aggregator (local, no API)
    scenes = run_phase_3(output_dir, video_path, temporal=temporal)

    # Phase 5: scene merger — merge Phase 3 + Phase 4 (local, no API)
    merged_scenes = run_phase_5(output_dir, video_path, scenes=scenes, video_analysis=video_analysis)

    # ── Phase 5.5: Appeal Structure ─────────────────────────────────────
    print("[Phase 5.5] Building appeal structure (scenes + groups) ...")
    from .appeal_clusterer import cluster_appeals_into_scenes, summarize_scenes, group_scenes

    # Extract appeals from Phase 4 persuasion_analysis
    _pa = video_analysis.get("persuasion_analysis", {})
    _appeals = _pa.get("appeal_points", []) if isinstance(_pa, dict) else []

    # Load temporal data for text_dwell / transition_texture
    temporal_path_55 = out / f"{video_name}_temporal.json"
    _temporal_raw = json.loads(temporal_path_55.read_text()) if temporal_path_55.exists() else {}

    # STT segments
    stt_path_55 = out / f"{video_name}_stt.json"
    _stt_segs = []
    if stt_path_55.exists():
        _stt_segs = json.loads(stt_path_55.read_text()).get("segments", [])

    # Frame quals
    qual_path_55 = out / f"{video_name}_frame_qual.json"
    _fq_list = json.loads(qual_path_55.read_text()) if qual_path_55.exists() else []

    # Cut boundaries from SceneDetect
    _cut_ts = _temporal_raw.get("cut_rhythm", {}).get("cut_timestamps", [])
    if not _cut_ts and scene_boundaries:
        _cut_boundaries = list(scene_boundaries)
    else:
        _video_dur = max((fq.get("timestamp", 0) for fq in _fq_list), default=30.0) + 0.5 if _fq_list else 30.0
        _cut_boundaries = []
        _prev = 0.0
        for ct in _cut_ts:
            _cut_boundaries.append((_prev, ct))
            _prev = ct
        _cut_boundaries.append((_prev, _video_dur))

    t_55 = time.perf_counter()
    appeal_scenes = cluster_appeals_into_scenes(
        appeals=_appeals,
        cut_boundaries=_cut_boundaries,
        stt_segments=_stt_segs,
        text_dwell_items=_temporal_raw.get("text_dwell", {}).get("items", []),
        transition_events=_temporal_raw.get("transition_texture", {}).get("events", []),
        frame_quals=_fq_list,
    )
    print(f"          → {len(appeal_scenes)} scenes clustered")

    # Product info from Phase 0.1
    _product_path = out / f"{video_name}_product.json"
    _product_info = json.loads(_product_path.read_text()) if _product_path.exists() else {}

    appeal_scenes = summarize_scenes(appeal_scenes, _product_info)
    appeal_groups = group_scenes(appeal_scenes, _product_info)
    print(f"          → {len(appeal_groups)} groups formed ({time.perf_counter() - t_55:.1f}s)")

    appeal_structure = {"scenes": appeal_scenes, "groups": appeal_groups}
    appeal_struct_path = out / f"{video_name}_appeal_structure.json"
    appeal_struct_path.write_text(json.dumps(appeal_structure, indent=2, ensure_ascii=False))
    print(f"          → saved to {appeal_struct_path}")

    # Phase 6: recipe builder (includes temporal profile + production guide)
    run_phase_6(output_dir, video_path, scenes=merged_scenes, video_analysis=video_analysis, temporal=temporal, product_data=product_scan.to_dict())

    # Phase 7: Integrated analysis + prescriptions (C-8, C-9, C-10)
    run_phase_7(output_dir, video_path, stt_data=stt_result.to_dict(), product_data=product_scan.to_dict(),
                product_name=product_name, product_category=product_category)