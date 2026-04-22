"""Frame extraction and video processing utilities.

Functions for video resizing, upload, and frame data aggregation.
"""

from __future__ import annotations

import shutil
import subprocess
import tempfile
import time as time_mod
from pathlib import Path
from dataclasses import dataclass

import cv2
import numpy as np
from google import genai
from google.genai import types

FPS_TARGET = 2
MAX_DIMENSION = 720  # Resize frames so longest side ≤ this


@dataclass
class ExtractedFrame:
    timestamp: float
    image: np.ndarray  # BGR, HWC
    jpeg_bytes: bytes


def extract_frames(
    video_path: str | Path,
    fps: float = FPS_TARGET,
    max_dimension: int = MAX_DIMENSION,
) -> list[ExtractedFrame]:
    """Extract frames from *video_path* at the given FPS rate.

    Returns a list of ``ExtractedFrame`` ordered by timestamp.
    """
    cap = cv2.VideoCapture(str(video_path))
    if not cap.isOpened():
        raise FileNotFoundError(f"Cannot open video: {video_path}")

    video_fps = cap.get(cv2.CAP_PROP_FPS)
    if video_fps <= 0:
        raise ValueError(f"Invalid video FPS: {video_fps}")

    frame_interval = int(round(video_fps / fps))
    if frame_interval < 1:
        frame_interval = 1

    frames: list[ExtractedFrame] = []
    frame_idx = 0

    while True:
        ret, frame = cap.read()
        if not ret:
            break

        if frame_idx % frame_interval == 0:
            timestamp = frame_idx / video_fps
            # Resize: longest side ≤ MAX_DIMENSION
            h, w = frame.shape[:2]
            if max(h, w) > max_dimension:
                scale = max_dimension / max(h, w)
                frame = cv2.resize(frame, (int(w * scale), int(h * scale)),
                                   interpolation=cv2.INTER_AREA)
            _, jpeg = cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 85])
            frames.append(
                ExtractedFrame(
                    timestamp=round(timestamp, 2),
                    image=frame,
                    jpeg_bytes=jpeg.tobytes(),
                )
            )

        frame_idx += 1

    cap.release()
    return frames


MAX_UPLOAD_SIZE_MB = 20


def _make_client() -> genai.Client:
    """Create a Gemini client."""
    from .gemini_client import make_gemini_client
    return make_gemini_client()


def _resize_video(video_path: str | Path, max_mb: int = MAX_UPLOAD_SIZE_MB, resolution: int = 720) -> Path:
    """Re-encode video to fit under max_mb using ffmpeg if needed."""
    src = Path(video_path)
    size_mb = src.stat().st_size / (1024 * 1024)

    if size_mb <= max_mb:
        return src

    print(f"  Video is {size_mb:.1f}MB (>{max_mb}MB), re-encoding for upload...")

    if not shutil.which("ffmpeg"):
        raise RuntimeError("ffmpeg not found. Install ffmpeg to resize large videos.")

    tmp = Path(tempfile.mktemp(suffix=".mp4"))
    # Target bitrate to fit under max_mb
    # Get duration first
    probe = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "default=noprint_wrappers=1:nokey=1", str(src)],
        capture_output=True, text=True,
    )
    duration = float(probe.stdout.strip())
    target_bitrate = int((max_mb * 8 * 1024) / duration * 0.9)  # 90% safety margin

    subprocess.run(
        ["ffmpeg", "-y", "-i", str(src),
         "-vf", f"scale=-2:{resolution}",
         "-b:v", f"{target_bitrate}k",
         "-c:v", "libx264", "-preset", "fast",
         "-c:a", "aac", "-b:a", "64k",
         "-movflags", "+faststart",
         str(tmp)],
        capture_output=True, check=True,
    )

    new_size = tmp.stat().st_size / (1024 * 1024)
    print(f"  Re-encoded: {new_size:.1f}MB")
    return tmp


def _upload_video(client: genai.Client, video_path: Path) -> types.File:
    """Upload video to Gemini File API with polling for processing."""
    print(f"  Uploading {video_path.name} to Gemini File API...")
    uploaded = client.files.upload(file=video_path)

    # Poll until file is processed
    while uploaded.state.name == "PROCESSING":
        print(f"  Processing... (state={uploaded.state.name})")
        time_mod.sleep(5)
        uploaded = client.files.get(name=uploaded.name)

    if uploaded.state.name == "FAILED":
        raise RuntimeError(f"File upload failed: {uploaded.state}")

    print(f"  Upload complete: {uploaded.name} (state={uploaded.state.name})")
    return uploaded


def _aggregate_artwork_context(frame_quals: list[dict]) -> str:
    """Aggregate Phase 2 artwork data into text context for Phase 4b prompt."""
    if not frame_quals:
        return ""

    from collections import Counter

    total = len(frame_quals)
    artworks = [f.get('artwork') for f in frame_quals if f.get('artwork')]
    if not artworks:
        return ""

    art_count = len(artworks)

    # Typography
    font_families = Counter()
    font_colors = Counter()
    font_weights = Counter()
    font_sizes = Counter()
    outline_count = 0
    shadow_count = 0
    bg_count = 0
    highlight_techniques = Counter()

    for a in artworks:
        typo = a.get('typography')
        if not typo:
            continue
        if typo.get('font_family'): font_families[typo['font_family']] += 1
        if typo.get('font_color'): font_colors[typo['font_color']] += 1
        if typo.get('font_weight'): font_weights[typo['font_weight']] += 1
        if typo.get('font_size_ratio'): font_sizes[typo['font_size_ratio']] += 1
        if typo.get('has_outline'): outline_count += 1
        if typo.get('has_shadow'): shadow_count += 1
        if typo.get('has_background'): bg_count += 1
        ht = typo.get('highlight_technique')
        if ht and ht != 'none': highlight_techniques[ht] += 1

    # Graphic elements
    graphic_counts = Counter()
    for a in artworks:
        for elem in (a.get('graphic_elements') or []):
            if elem != 'none':
                graphic_counts[elem] += 1

    # Layout zones
    zone_counts = {'top': Counter(), 'middle': Counter(), 'bottom': Counter()}
    for a in artworks:
        lz = a.get('layout_zones') or {}
        for zone in ['top', 'middle', 'bottom']:
            if lz.get(zone):
                zone_counts[zone][lz[zone]] += 1

    # Color design
    bg_colors = Counter()
    accent_colors = Counter()
    contrast_levels = Counter()
    for a in artworks:
        cd = a.get('color_design') or {}
        if cd.get('primary_bg_color'): bg_colors[cd['primary_bg_color']] += 1
        if cd.get('accent_color'): accent_colors[cd['accent_color']] += 1
        if cd.get('contrast_level'): contrast_levels[cd['contrast_level']] += 1

    # Build text
    lines = ["## 프레임별 실측 아트워크 데이터 (Phase 2 분석 결과, {}/{} 프레임)".format(art_count, total)]

    lines.append("\n[타이포그래피]")
    if font_families:
        lines.append(f"- 주 폰트: {font_families.most_common(3)}")
    if font_weights:
        lines.append(f"- 굵기: {font_weights.most_common(3)}")
    if font_colors:
        lines.append(f"- 폰트 색상 빈도: {font_colors.most_common(5)}")
    if font_sizes:
        lines.append(f"- 폰트 크기: {font_sizes.most_common(3)}")
    lines.append(f"- 외곽선: {outline_count}/{art_count}프레임, 그림자: {shadow_count}/{art_count}프레임, 배경박스: {bg_count}/{art_count}프레임")
    if highlight_techniques:
        lines.append(f"- 하이라이트 기법: {highlight_techniques.most_common(5)}")

    if graphic_counts:
        lines.append("\n[그래픽 요소]")
        for elem, cnt in graphic_counts.most_common(10):
            lines.append(f"- {elem}: {cnt}회")

    lines.append("\n[레이아웃]")
    for zone in ['top', 'middle', 'bottom']:
        if zone_counts[zone]:
            lines.append(f"- {zone}: {zone_counts[zone].most_common(3)}")

    if bg_colors:
        lines.append("\n[컬러]")
        lines.append(f"- 배경 주색: {bg_colors.most_common(3)}")
        if accent_colors:
            lines.append(f"- 액센트: {accent_colors.most_common(3)}")
        if contrast_levels:
            lines.append(f"- 대비: {contrast_levels.most_common(3)}")

    return "\n".join(lines)