"""Background worker: runs V2 pipeline directly, saves results to Supabase."""

import asyncio
import json
import logging
import os
import subprocess
from datetime import datetime, timezone
from pathlib import Path

import nest_asyncio
nest_asyncio.apply()

from app.config import (
    OUTPUT_DIR,
    UPLOAD_DIR,
    R2_BUCKET_NAME,
)
from app.services.storage import _supabase, _s3
from app.services.thumbnail import _clamp_appeal_structure, _extract_thumbnails, _generate_cover_thumbnail
from app.services.normalized import _build_summary, _save_normalized_data, _save_analysis_summary
from app.services.category import _resolve_category_id
from app.services.brand_channel import _match_or_create_brand, _extract_channel_from_url, _upsert_channel
from app.services.content_dna import _build_content_dna
from app.services.retry import retry_on_gemini_error

logger = logging.getLogger(__name__)


# ── 조회수 수집 스켈레톤 (R88) ─────────────────────────────────────────────


async def _collect_views(source_url: str) -> int | None:
    """플랫폼별 조회수 수집. 실패 시 None."""
    try:
        if "instagram.com" in source_url or "instagr.am" in source_url:
            return None  # TODO: Instagram Reels API 연동
        elif "youtube.com" in source_url or "youtu.be" in source_url:
            return None  # TODO: YouTube Data API 연동
        elif "tiktok.com" in source_url:
            return None  # TODO: TikTok API 연동
    except Exception:
        return None
    return None


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _update_job(job_id: str, **fields) -> None:
    _supabase().table("jobs").update(fields).eq("id", job_id).execute()


def run_analysis(job_id: str, r2_key: str, product_name: str | None = None, product_category: str | None = None, source_type: str | None = None, language: str | None = None) -> None:
    """Download video from R2, run V2 pipeline, persist results, clean up."""
    output_dir = str(OUTPUT_DIR / job_id)

    # Fetch job metadata once (language, user_id, source_url) — replaces 5 individual queries
    job_language = language
    job_user_id = None
    job_source_url = None
    try:
        _job_row = _supabase().table("jobs").select("language, user_id, source_url").eq("id", job_id).limit(1).execute()
        if _job_row.data:
            job_language = _job_row.data[0].get("language") or job_language
            job_user_id = _job_row.data[0].get("user_id")
            job_source_url = _job_row.data[0].get("source_url")
    except (ConnectionError, TimeoutError) as e:
        logger.warning(f"Failed to fetch job metadata for {job_id}: {e}")
    language = job_language or "ko"

    # Determine local path for downloaded video
    filename = Path(r2_key).name
    suffix = Path(filename).suffix
    video_path = UPLOAD_DIR / f"{job_id}{suffix}"

    # Mark job as processing
    _update_job(job_id, status="processing", started_at=_now())

    try:
        # Download from R2
        s3 = _s3()
        s3.download_file(R2_BUCKET_NAME, r2_key, str(video_path))

        # Downscale to 480p (short side) — skip if already ≤480p
        downscaled_path = UPLOAD_DIR / f"{job_id}_480p{suffix}"
        try:
            # Check current resolution with ffprobe
            probe_proc = subprocess.run(
                [
                    "ffprobe", "-v", "error",
                    "-select_streams", "v:0",
                    "-show_entries", "stream=width,height",
                    "-of", "csv=p=0",
                    str(video_path),
                ],
                capture_output=True, text=True, timeout=30,
            )
            short_side = 9999
            if probe_proc.returncode == 0 and probe_proc.stdout.strip():
                parts = probe_proc.stdout.strip().split(",")
                if len(parts) == 2:
                    w, h = int(parts[0]), int(parts[1])
                    short_side = min(w, h)
                    print(f"[worker:{job_id[:8]}] Video resolution: {w}x{h} (short side: {short_side})")

            if short_side <= 480:
                print(f"[worker:{job_id[:8]}] Already ≤480p, skipping downscale")
            else:
                ds_proc = subprocess.run(
                    [
                        "ffmpeg", "-y", "-i", str(video_path),
                        "-vf", "scale='if(gt(iw,ih),-2,480)':'if(gt(iw,ih),480,-2)'",
                        "-c:v", "libx264", "-preset", "fast", "-crf", "23",
                        "-c:a", "aac", "-b:a", "128k",
                        str(downscaled_path),
                    ],
                    capture_output=True, text=True, timeout=120,
                )
                if ds_proc.returncode == 0 and downscaled_path.exists():
                    print(f"[worker:{job_id[:8]}] Downscaled to 480p: {video_path.stat().st_size // 1024}KB -> {downscaled_path.stat().st_size // 1024}KB")
                    video_path.unlink()
                    downscaled_path.rename(video_path)
                else:
                    print(f"[worker:{job_id[:8]}] Downscale failed, using original: {ds_proc.stderr[:200]}")
                    if downscaled_path.exists():
                        downscaled_path.unlink()
        except (OSError, subprocess.CalledProcessError) as e:
            logger.warning(f"[worker:{job_id[:8]}] Downscale error, using original: {e}")
            if downscaled_path.exists():
                downscaled_path.unlink()

        # ── V2 Pipeline: direct async call ──
        from core.orchestrator import PipelineConfig, run_pipeline

        config = PipelineConfig(
            video_path=str(video_path),
            output_dir=output_dir,
            gemini_api_key=os.environ.get("GEMINI_API_KEY"),
            gemini_api_key_pro=os.environ.get("GEMINI_API_KEY_PRO"),
            soniox_api_key=os.environ.get("SONIOX_API_KEY"),
            job_id=job_id,
            source_type=source_type,
            output_language=language,
        )

        def _run_pipeline_sync():
            return asyncio.run(run_pipeline(config))

        pipeline_result = retry_on_gemini_error(
            _run_pipeline_sync,
            label=f"pipeline:{job_id[:8]}",
        )

        if pipeline_result.recipe is None:
            _update_job(
                job_id,
                status="failed",
                completed_at=_now(),
                error_message="V2 pipeline completed but recipe is None",
            )
            return

        recipe_json = pipeline_result.recipe.model_dump(mode="json")

        # Build a lightweight summary for fast loading
        try:
            summary = _build_summary(recipe_json)
        except (KeyError, ValueError, TypeError) as exc:
            logger.warning(f"[pipeline:{job_id[:8]}] ⚠️ Summary build failed: {exc}")
            summary = {}

        # Extract thumbnails from V2 scenes
        thumbnails_json = None
        v2_scenes = recipe_json.get("visual", {}).get("scenes", [])
        if v2_scenes:
            clamped = _clamp_appeal_structure({"scenes": v2_scenes}, str(video_path))
            v2_scenes = clamped.get("scenes", v2_scenes)
            try:
                thumb_map = _extract_thumbnails(str(video_path), v2_scenes, job_id)
                if thumb_map:
                    thumbnails_json = thumb_map
                    print(f"[pipeline:{job_id[:8]}] Extracted {len(thumb_map)} thumbnails", flush=True)
            except (OSError, subprocess.CalledProcessError, KeyError) as exc:
                logger.warning(f"[pipeline:{job_id[:8]}] Thumbnail extraction failed: {exc}")

        # Extract cover thumbnail (mid-point frame) for project listing
        try:
            _generate_cover_thumbnail(str(video_path), job_id, _update_job)
        except (OSError, subprocess.CalledProcessError) as exc:
            logger.warning(f"[pipeline:{job_id[:8]}] Cover thumbnail failed: {exc}")

        # Save to results table
        try:
            insert_data = {
                "job_id": job_id,
                "recipe_json": recipe_json,
                "summary_json": summary,
                "thumbnails_json": thumbnails_json,
            }
            resp = _supabase().table("results").insert(insert_data).execute()
            result_id = resp.data[0]["id"] if resp.data else None
        except Exception as exc:
            print(f"[pipeline:{job_id[:8]}] ⚠️ Results insert failed: {exc}", flush=True)
            import traceback
            traceback.print_exc()
            raise

        # Save STT / Temporal raw JSON for downstream use
        if result_id:
            try:
                extra = {}
                p1 = pipeline_result.phase_results.get('P1_STT')
                if p1 is not None:
                    extra['stt_json'] = p1.model_dump(mode='json') if hasattr(p1, 'model_dump') else (p1 if isinstance(p1, dict) else {})
                p3_temporal = pipeline_result.phase_results.get('P3_EXTRACT')
                if p3_temporal is not None:
                    extra['temporal_json'] = p3_temporal.model_dump(mode='json') if hasattr(p3_temporal, 'model_dump') else (p3_temporal if isinstance(p3_temporal, dict) else {})
                if extra:
                    _supabase().table('results').update(extra).eq('id', result_id).execute()
            except (ConnectionError, TimeoutError) as exc:
                logger.warning(f'[pipeline:{job_id[:8]}] stt/temporal save failed: {exc}')

        # Save normalized analysis data (claims + blocks)
        if result_id and recipe_json:
            try:
                _save_normalized_data(result_id, recipe_json, job_id)
            except (ConnectionError, TimeoutError, KeyError, ValueError) as exc:
                logger.warning(f"[pipeline:{job_id[:8]}] ⚠️ Normalized data insert failed: {exc}")
                import traceback
                traceback.print_exc()

        # Save analysis summary for data collection pipeline
        if result_id and recipe_json:
            try:
                _save_analysis_summary(result_id, job_id, recipe_json, job_user_id)
            except (ConnectionError, TimeoutError, KeyError) as exc:
                logger.warning(f"[pipeline:{job_id[:8]}] ⚠️ Analysis summary insert failed: {exc}")

        # ── 조회수 수집 (R88) ──
        if result_id:
            try:
                if job_source_url:
                    views = asyncio.get_event_loop().run_until_complete(_collect_views(job_source_url))
                    if views is not None:
                        _supabase().table("analysis_summary").update({
                            "views": views,
                            "views_collected_at": _now(),
                        }).eq("job_id", job_id).execute()
                        logger.info(f"[pipeline:{job_id[:8]}] Views collected: {views}")
            except (ConnectionError, TimeoutError, KeyError, ValueError) as exc:
                logger.warning(f"[pipeline:{job_id[:8]}] Views collection failed: {exc}")

        # ── content_dna + brand + channel 자동 생성 ──
        if result_id and recipe_json:
            try:
                brand_name = recipe_json.get("product", {}).get("brand")
                category_id = _resolve_category_id(recipe_json)
                brand_id = _match_or_create_brand(brand_name, category_id)

                channel_id = None
                if job_source_url:
                    plat, ch_url, ch_name = _extract_channel_from_url(job_source_url)
                    channel_id = _upsert_channel(plat, ch_url, ch_name, brand_id)

                _build_content_dna(result_id, job_id, recipe_json, brand_id, channel_id, job_source_url)

            except (ConnectionError, TimeoutError, KeyError, ValueError) as exc:
                logger.warning(f"[pipeline:{job_id[:8]}] ⚠️ content_dna build failed: {exc}")
                import traceback
                traceback.print_exc()

        # Log analyze_complete event
        try:
            if job_user_id:
                _supabase().table("user_activity_logs").insert({
                    "user_id": job_user_id,
                    "action": "analyze_complete",
                    "result_id": result_id,
                    "metadata": {"job_id": job_id},
                }).execute()
        except (ConnectionError, TimeoutError) as exc:
            logger.warning("analyze_complete log failed: %s", exc)

        # ── library_items 자동 upsert (R112) ──
        try:
            _job_for_lib = _supabase().table("jobs").select("thumbnail_url, source_url, video_url").eq("id", job_id).limit(1).execute()
            _jdata = _job_for_lib.data[0] if _job_for_lib.data else {}
            lib_row = {
                "user_id": job_user_id,
                "job_id": job_id,
                "platform": recipe_json.get("meta", {}).get("platform", "instagram"),
                "source": "analysis",
                "title": recipe_json.get("product", {}).get("name") or recipe_json.get("identity", {}).get("name") or "분석 결과",
                "thumbnail_url": _jdata.get("thumbnail_url", ""),
                "original_url": _jdata.get("source_url", ""),
                "video_url": _jdata.get("video_url", ""),
                "tags": [recipe_json.get("identity", {}).get("category_ko", "")] if recipe_json.get("identity", {}).get("category_ko") else [],
            }
            if job_user_id:
                sb = _supabase()
                existing = sb.table("library_items").select("id").eq("job_id", job_id).limit(1).execute()
                if existing.data:
                    sb.table("library_items").update(lib_row).eq("id", existing.data[0]["id"]).execute()
                    logger.info(f"[worker:{job_id[:8]}] library_items updated")
                else:
                    sb.table("library_items").insert(lib_row).execute()
                    logger.info(f"[worker:{job_id[:8]}] library_items inserted")
        except Exception as exc:
            logger.warning(f"[worker:{job_id[:8]}] library_items upsert failed: {exc}")

        # Mark job completed
        _update_job(job_id, status="completed", completed_at=_now())

    except (OSError, subprocess.CalledProcessError, ConnectionError, TimeoutError,
            KeyError, ValueError, TypeError, AttributeError, IndexError) as exc:
        _update_job(
            job_id,
            status="failed",
            completed_at=_now(),
            error_message=str(exc)[:2000],
        )
        logger.error(f"[worker:{job_id[:8]}] run_analysis failed: {exc}", exc_info=True)
    finally:
        # Clean up local video file and output directory
        try:
            Path(video_path).unlink(missing_ok=True)
        except OSError as e:
            logger.warning(f"Failed to cleanup video file {video_path}: {e}")
        try:
            import shutil
            out_dir = OUTPUT_DIR / job_id
            if out_dir.exists():
                shutil.rmtree(out_dir, ignore_errors=True)
        except OSError as e:
            logger.warning(f"Failed to cleanup output dir {job_id}: {e}")
