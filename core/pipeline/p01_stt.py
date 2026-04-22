"""P1: STT — Soniox 음성인식.

영상에서 오디오 추출 → Soniox API로 STT → STTOutput 반환.
V1 stt_extractor.py 로직을 async 인터페이스로 래핑.
"""

from __future__ import annotations

import asyncio
import json
import logging
import math
import os
import re
import subprocess
import tempfile
import time
from pathlib import Path

import requests

from core.schemas.enums import NarrationType
from core.schemas.pipeline import STTOutput, STTSegment, STTWord

logger = logging.getLogger(__name__)

# ── 문장 경계 판정 (V1 그대로) ──────────────────────────────────────────────

ABBREVIATIONS = {
    "mr.", "mrs.", "ms.", "dr.", "jr.", "sr.", "st.", "prof.",
    "gov.", "hon.", "u.s.", "u.k.", "a.m.", "p.m.",
}

_decimal_re = re.compile(r"^\d+\.\d+$")
_acronym_re = re.compile(r"^(?:[A-Za-z]\.){2,}$")
_url_re = re.compile(r"^[\w\.-]+\.[A-Za-z]{2,}$")
_ellipsis_re = re.compile(r"\.\.\.$")
_email_re = re.compile(r"^[\w\.-]+@[\w\.-]+\.\w+$")


def _is_sentence_boundary(token: str) -> bool:
    t = token.lower()
    if t.endswith(("。", "?", "!", "？", "！")):
        return True
    if t.endswith("."):
        if t in ABBREVIATIONS:
            return False
        if _decimal_re.match(t) or _acronym_re.match(token):
            return False
        if _url_re.match(token) or _email_re.match(token):
            return False
        if _ellipsis_re.search(token):
            return False
        return True
    return False


def _group_tokens_into_sentences(data: dict) -> list[dict]:
    """Soniox 토큰 → 문장 단위 세그먼트."""
    tokens = data.get("tokens", [])
    words: list[dict] = []
    current = None
    for t in tokens:
        txt = t["text"]
        if txt.startswith(" ") or current is None:
            if current is not None:
                words.append(current)
            current = {
                "word": txt.lstrip(),
                "start": int(t["start_ms"]),
                "end": int(t["end_ms"]),
            }
        else:
            current["word"] += txt
            current["end"] = int(t["end_ms"])
    if current:
        words.append(current)

    sentences: list[dict] = []
    current_sentence: list[dict] = []
    special_re = re.compile(r"^[\-–—\.\,\!\?\:\;\'\"\(\)\[\]\{\}\|\/\\]+$")

    for w in words:
        if special_re.match(w["word"]):
            continue
        current_sentence.append(w)
        if _is_sentence_boundary(w["word"]):
            sent = " ".join(x["word"] for x in current_sentence)
            if not sent.strip():
                continue
            sentences.append({
                "text": sent,
                "start_ms": current_sentence[0]["start"],
                "end_ms": current_sentence[-1]["end"],
                "_words": list(current_sentence),  # word-level timestamp 보존
            })
            current_sentence.clear()

    if current_sentence:
        sent = " ".join(x["word"] for x in current_sentence)
        if sent.strip():
            sentences.append({
                "text": sent,
                "start_ms": current_sentence[0]["start"],
                "end_ms": current_sentence[-1]["end"],
                "_words": list(current_sentence),
            })

    # 긴 segment 분할: 4초 넘으면 쉼표 위치의 word timestamp에서 정확히 자르기
    sentences = _split_long_segments(sentences)
    # _words 제거 (downstream에 불필요)
    for s in sentences:
        s.pop("_words", None)
    return sentences


def _split_long_segments(sentences: list[dict], max_duration_ms: int = 4000) -> list[dict]:
    """4초 넘는 segment를 최적 쉼표 위치에서 1회 분할. word-level timestamp 활용.
    
    분할 전략: segment 중간 지점(duration/2)에서 가장 가까운 쉼표에서 자른다.
    분할 후에도 4초 넘는 조각이 있으면 재귀적으로 다시 분할.
    """
    result = []
    for seg in sentences:
        duration = seg["end_ms"] - seg["start_ms"]
        words = seg.get("_words", [])
        if duration <= max_duration_ms or not words:
            result.append(seg)
            continue

        # 쉼표가 붙은 word 인덱스 찾기
        comma_indices = []
        for i, w in enumerate(words):
            if w["word"].endswith(",") and i < len(words) - 1:
                comma_indices.append(i)

        if not comma_indices:
            result.append(seg)
            continue

        # 중간 지점에서 가장 가까운 쉼표 찾기
        mid_ms = seg["start_ms"] + duration // 2
        best_ci = min(comma_indices, key=lambda ci: abs(words[ci]["end"] - mid_ms))

        # 앞 부분
        front_words = words[:best_ci + 1]
        front_text = " ".join(w["word"] for w in front_words)
        if front_text.endswith(","):
            front_text = front_text[:-1].rstrip()
        front_seg = {
            "text": front_text,
            "start_ms": front_words[0]["start"],
            "end_ms": front_words[-1]["end"],
            "_words": front_words,
        }

        # 뒷 부분
        back_words = words[best_ci + 1:]
        back_text = " ".join(w["word"] for w in back_words)
        back_seg = {
            "text": back_text,
            "start_ms": back_words[0]["start"],
            "end_ms": back_words[-1]["end"],
            "_words": back_words,
        }

        # 재귀: 아직 4초 넘는 조각이 있으면 다시 분할
        result.extend(_split_long_segments([front_seg], max_duration_ms))
        result.extend(_split_long_segments([back_seg], max_duration_ms))

    return result


# ── Soniox API 클라이언트 (V1 그대로) ───────────────────────────────────────


class SonioxClient:
    """Soniox async STT 클라이언트."""

    API_BASE = "https://api.soniox.com"

    def __init__(self, api_key: str | None = None, model: str = "stt-async-preview"):
        self.api_key = api_key or os.environ.get("SONIOX_API_KEY", "")
        if not self.api_key:
            raise ValueError("SONIOX_API_KEY not set")
        self.model = model
        self.headers = {"Authorization": f"Bearer {self.api_key}"}
        self.input_tokens = 0
        self.output_tokens = 0

    def transcribe(self, audio_path: str) -> dict:
        """업로드 → 폴링 → 트랜스크립트 반환 (동기)."""
        with open(audio_path, "rb") as f:
            resp = requests.post(
                f"{self.API_BASE}/v1/files",
                headers=self.headers,
                files={"file": f},
                timeout=60,
            )
        resp.raise_for_status()
        file_id = resp.json()["id"]
        logger.info(f"[Soniox] File uploaded: {file_id}")

        transcription_id = None
        try:
            payload = {
                "file_id": file_id,
                "model": self.model,
                "language_hints": ["ko", "en", "ja"],
                "include_word_timings": True,
            }
            resp = requests.post(
                f"{self.API_BASE}/v1/transcriptions",
                headers={**self.headers, "Content-Type": "application/json"},
                json=payload,
                timeout=30,
            )
            resp.raise_for_status()
            transcription_id = resp.json()["id"]
            logger.info(f"[Soniox] Transcription created: {transcription_id}")

            MAX_POLL_ATTEMPTS = 90  # 2초 × 90 = 180초 (3분)
            poll_count = 0
            while True:
                poll_count += 1
                if poll_count > MAX_POLL_ATTEMPTS:
                    raise RuntimeError(
                        f"STT transcription timed out after {MAX_POLL_ATTEMPTS * 2}s "
                        f"(transcription_id: {transcription_id})"
                    )
                resp = requests.get(
                    f"{self.API_BASE}/v1/transcriptions/{transcription_id}",
                    headers=self.headers,
                    timeout=30,
                )
                resp.raise_for_status()
                status_data = resp.json()
                if status_data["status"] == "completed":
                    break
                if status_data["status"] == "error":
                    raise RuntimeError(
                        f"Soniox transcription failed: "
                        f"{status_data.get('error_message', 'unknown')}"
                    )
                time.sleep(2)

            resp = requests.get(
                f"{self.API_BASE}/v1/transcriptions/{transcription_id}/transcript",
                headers=self.headers,
                timeout=30,
            )
            resp.raise_for_status()
            data = resp.json()

            tokens = data.get("tokens", [])
            self.output_tokens = len(tokens)
            if tokens:
                audio_ms = tokens[-1].get("end_ms", 0)
                self.input_tokens = math.ceil(audio_ms / 1000.0 * 8.333)

            return data

        finally:
            self._cleanup(transcription_id, file_id)

    def _cleanup(self, transcription_id: str | None, file_id: str) -> None:
        for resource, rid in [("transcriptions", transcription_id), ("files", file_id)]:
            if rid:
                try:
                    requests.delete(
                        f"{self.API_BASE}/v1/{resource}/{rid}",
                        headers=self.headers,
                        timeout=10,
                    )
                except Exception as e:
                    logger.warning(f"[Soniox] Failed to delete {resource}/{rid}: {e}")


# ── 오디오 추출 ─────────────────────────────────────────────────────────────


def _extract_audio(video_path: str) -> str:
    """ffmpeg로 영상에서 WAV 오디오 추출 (16kHz mono)."""
    tmp = tempfile.NamedTemporaryFile(suffix=".wav", delete=False)
    output_path = tmp.name
    tmp.close()

    cmd = [
        "ffmpeg", "-y", "-i", video_path,
        "-vn",
        "-acodec", "pcm_s16le",
        "-ar", "16000",
        "-ac", "1",
        output_path,
    ]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        os.unlink(output_path)
        raise RuntimeError(f"ffmpeg failed: {result.stderr[:500]}")

    return output_path


# ── Narration type 판정 ─────────────────────────────────────────────────────

VOICE_THRESHOLD_SEC = 5.0


def _detect_narration_type(total_speech_sec: float) -> NarrationType:
    """V1 voice→VOICE, caption/silent→NONE."""
    if total_speech_sec >= VOICE_THRESHOLD_SEC:
        return NarrationType.VOICE
    return NarrationType.NONE


# ── Word-level 변환 ──────────────────────────────────────────────────────────


def _build_words(data: dict) -> list[STTWord]:
    """Soniox tokens → STTWord 리스트. 공백 시작 토큰 기준으로 word 결합."""
    tokens = data.get("tokens", [])
    raw_words: list[dict] = []
    current = None
    for t in tokens:
        txt = t["text"]
        if txt.startswith(" ") or current is None:
            if current is not None:
                raw_words.append(current)
            current = {
                "word": txt.lstrip(),
                "start": int(t["start_ms"]),
                "end": int(t["end_ms"]),
            }
        else:
            current["word"] += txt
            current["end"] = int(t["end_ms"])
    if current:
        raw_words.append(current)

    # 특수문자만으로 이루어진 토큰 제거
    special_re = re.compile(r"^[\-–—\.\,\!\?\:\;\'\"\(\)\[\]\{\}\|\/\\]+$")
    return [
        STTWord(
            text=w["word"],
            start=round(w["start"] / 1000.0, 3),
            end=round(w["end"] / 1000.0, 3),
        )
        for w in raw_words
        if not special_re.match(w["word"])
    ]


# ── run 인터페이스 ──────────────────────────────────────────────────────────


def _run_sync(video_path: str, output_dir: str, api_key: str | None = None) -> tuple[STTOutput, dict]:
    """동기 실행 본체."""
    audio_path = None
    usage: dict = {}
    try:
        audio_path = _extract_audio(video_path)
        logger.info(f"[P1] Audio extracted: {audio_path}")

        client = SonioxClient(api_key=api_key)
        raw_data = client.transcribe(audio_path)

        sentences = _group_tokens_into_sentences(raw_data)

        segments = []
        for sent in sentences:
            segments.append(STTSegment(
                start=round(sent["start_ms"] / 1000.0, 3),
                end=round(sent["end_ms"] / 1000.0, 3),
                text=sent["text"],
            ))

        # Soniox tokens → STTWord 변환 (word 결합 로직은 _group_tokens_into_sentences와 동일)
        words = _build_words(raw_data)

        total_speech_sec = sum(s.end - s.start for s in segments)
        full_text = " ".join(s.text for s in segments)
        narration_type = _detect_narration_type(total_speech_sec)

        result = STTOutput(
            narration_type=narration_type,
            segments=segments,
            words=words,
            full_text=full_text,
            total_speech_sec=round(total_speech_sec, 2),
        )

        # 사용량 추적
        usage = {
            "input_tokens": 0,
            "output_tokens": 0,
            "model": "soniox",
            "audio_duration_sec": round(total_speech_sec, 2),
        }

        # 중간 산출물 저장
        out_dir = Path(output_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        out_path = out_dir / "p01_stt.json"
        out_path.write_text(
            json.dumps(result.model_dump(mode="json"), indent=2, ensure_ascii=False)
        )
        logger.info(f"[P1] Saved: {out_path}")

        return result, usage

    except Exception as e:
        logger.error(f"[P1] STT failed: {e}")
        print(f"  ⚠️  STT 실패: {e}. none으로 대체합니다.")
        return STTOutput(
            narration_type=NarrationType.NONE,
            segments=[],
            full_text="",
            total_speech_sec=0.0,
        ), usage

    finally:
        if audio_path and os.path.exists(audio_path):
            try:
                os.unlink(audio_path)
            except OSError:
                pass


async def run(
    video_path: str,
    output_dir: str,
    api_key: str | None = None,
) -> tuple[STTOutput, dict]:
    """P1 STT 비동기 진입점.

    Soniox API가 동기이므로 asyncio.to_thread로 래핑.
    """
    return await asyncio.to_thread(_run_sync, video_path, output_dir, api_key)
