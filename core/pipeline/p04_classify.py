"""P4: CLASSIFY — 프레임 정성 분류.

P3에서 추출한 프레임 JPEG를 8장씩 배치로 Gemini Flash에 전송하여
정성 분류를 수행한다.

필드: shot_type, has_product, has_person, description, texts (FrameText 배열)
"""

from __future__ import annotations

import asyncio
import json
import logging
from pathlib import Path

from google.genai import types

from core.gemini_utils import make_client
from core.schemas.pipeline import ClassifyFrame, ClassifyOutput, FrameText

_DEFAULT_FRAME = {
    "shot_type": "unknown",
    "has_product": False,
    "has_person": False,
    "description": "",
    "text_content": None,
    "text_position": None,
    "texts": [],
}

logger = logging.getLogger(__name__)

MODEL = "gemini-2.5-flash"
BATCH_SIZE = 8
BATCH_DELAY = 1.0  # 배치 간 딜레이 (초)
MAX_RETRIES = 3

PROMPT_TEMPLATE = """\
Analyze each frame. Return JSON array.

Per frame:
- timestamp: float (provided)
- shot_type: closeup(>60%) / medium(30-60%) / wide(<30%) / overhead / pov
- has_product: true/false — is a product or product packaging visible?
- has_person: true/false — is a person (face or body) visible?
- description: What is shown in this frame? (1 sentence, in {output_language})
  - 객관적으로 보이는 것만 서술 (해석/판단 금지)
  - 예: "참외 단면 클로즈업, 과즙이 흐름", "여성이 제품을 손에 들고 카메라를 봄"
  - 제품명이 보이면 포함, 안 보이면 일반 명사 사용
- texts: 화면에 표시된 모든 텍스트를 배열로 추출. 각 항목:
  - content: 텍스트 내용 (그대로 추출, 장식용 텍스트/로고/워터마크 제외)
  - position: 텍스트 위치 — top / center / bottom
  - size: 텍스트 크기 — large / medium / small
  - emphasis: 강조 방식 — bold / color / outline / glow 등 (없으면 null)
  텍스트가 없으면 빈 배열 []
"""

# response_schema용 배열 스키마
_RESPONSE_SCHEMA = {
    "type": "ARRAY",
    "items": {
        "type": "OBJECT",
        "properties": {
            "timestamp": {"type": "NUMBER"},
            "shot_type": {
                "type": "STRING",
                "enum": ["closeup", "medium", "wide", "overhead", "pov"],
            },
            "has_product": {"type": "BOOLEAN"},
            "has_person": {"type": "BOOLEAN"},
            "description": {"type": "STRING"},
            "texts": {
                "type": "ARRAY",
                "items": {
                    "type": "OBJECT",
                    "properties": {
                        "content": {"type": "STRING"},
                        "position": {"type": "STRING"},
                        "size": {"type": "STRING"},
                        "emphasis": {"type": "STRING"},
                    },
                    "required": ["content", "position", "size"],
                },
            },
        },
        "required": [
            "timestamp",
            "shot_type",
            "has_product",
            "has_person",
            "description",
            "texts",
        ],
    },
}


def _extract_usage(response) -> dict:
    """Gemini response에서 usage_metadata 추출."""
    usage = {"input_tokens": 0, "output_tokens": 0, "model": MODEL}
    meta = getattr(response, "usage_metadata", None)
    if meta:
        usage["input_tokens"] = getattr(meta, "prompt_token_count", 0) or 0
        usage["output_tokens"] = getattr(meta, "candidates_token_count", 0) or 0
    return usage


async def _classify_single(
    client,
    ts: float,
    jpeg_bytes: bytes,
    prompt: str = "",
) -> ClassifyFrame:
    """단일 프레임 분류 (폴백용). 실패 시 기본값 반환."""
    contents = [
        types.Part.from_bytes(data=jpeg_bytes, mime_type="image/jpeg"),
        types.Part.from_text(text=prompt),
    ]
    for attempt in range(MAX_RETRIES + 1):
        try:
            response = await client.aio.models.generate_content(
                model=MODEL,
                contents=contents,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=_RESPONSE_SCHEMA,
                    temperature=0,
                ),
            )
            items = json.loads(response.text)
            item = items[0] if items else {}
            item["timestamp"] = ts
            frame = ClassifyFrame.model_validate(item)
            # texts → text_content/text_position 레거시 호환 채움
            if frame.texts and not frame.text_content:
                frame.text_content = " ".join(t.content for t in frame.texts)
                frame.text_position = frame.texts[0].position
            return frame
        except Exception as e:
            if attempt < MAX_RETRIES:
                wait = 2 ** attempt * 3
                logger.warning(
                    "프레임 %.1f 개별 재시도 %d/%d (%s), %ds 대기...",
                    ts, attempt + 1, MAX_RETRIES, type(e).__name__, wait,
                )
                await asyncio.sleep(wait)
            else:
                logger.warning("프레임 %.1f 최종 실패, 기본값 사용: %s", ts, e)
                return ClassifyFrame.model_validate({**_DEFAULT_FRAME, "timestamp": ts})


async def _classify_batch(
    client,
    batch: list[tuple[float, bytes]],
    prompt: str = "",
) -> tuple[list[ClassifyFrame], dict]:
    """단일 배치 (최대 8장) 분류."""
    # 이미지 파트 + 프롬프트 구성
    contents: list[types.Part] = []
    for _ts, jpeg_bytes in batch:
        contents.append(types.Part.from_bytes(data=jpeg_bytes, mime_type="image/jpeg"))
    contents.append(types.Part.from_text(text=prompt))

    for attempt in range(MAX_RETRIES + 1):
        try:
            response = await client.aio.models.generate_content(
                model=MODEL,
                contents=contents,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=_RESPONSE_SCHEMA,
                    temperature=0,
                ),
            )
            items = json.loads(response.text)

            # 개별 프레임 파싱 방어
            frames = []
            for i, (ts, _jpeg) in enumerate(batch):
                try:
                    item = items[i] if i < len(items) else {}
                    item["timestamp"] = ts
                    frame = ClassifyFrame.model_validate(item)
                    # texts → text_content/text_position 레거시 호환 채움
                    if frame.texts and not frame.text_content:
                        frame.text_content = " ".join(t.content for t in frame.texts)
                        frame.text_position = frame.texts[0].position
                    frames.append(frame)
                except Exception as parse_err:
                    logger.warning("프레임 %.1f 파싱 실패, 기본값 사용: %s", ts, parse_err)
                    frames.append(ClassifyFrame.model_validate({**_DEFAULT_FRAME, "timestamp": ts}))
            return frames, _extract_usage(response)

        except Exception as e:
            if attempt < MAX_RETRIES:
                wait = 2 ** attempt * 3
                logger.warning(
                    "배치 분류 재시도 %d/%d (%s), %ds 대기...",
                    attempt + 1,
                    MAX_RETRIES,
                    type(e).__name__,
                    wait,
                )
                await asyncio.sleep(wait)
            else:
                # 배치 전체 실패: 프레임 1장씩 개별 API 콜로 폴백
                logger.warning(
                    "배치 전체 실패, %d장 개별 폴백 시도: %s",
                    len(batch), e,
                )
                frames = []
                for ts, jpeg_bytes in batch:
                    frame = await _classify_single(client, ts, jpeg_bytes, prompt=prompt)
                    frames.append(frame)
                return frames, {"input_tokens": 0, "output_tokens": 0, "model": MODEL}


async def run(
    frames_dir: str,
    timestamps: list[float],
    api_key: str | None = None,
    output_language: str = "ko",
) -> tuple[ClassifyOutput, dict]:
    """P4 CLASSIFY 실행.

    Args:
        frames_dir: P3이 저장한 프레임 디렉토리 (output/{name}/frames/)
        timestamps: 프레임 타임스탬프 리스트 (P3 ExtractOutput.frames에서 추출)
        api_key: Gemini API 키
        output_language: 출력 언어 코드 (ko, en, ja 등)

    Returns:
        (ClassifyOutput, usage_dict)
    """
    prompt = PROMPT_TEMPLATE.format(output_language=output_language)
    frames_path = Path(frames_dir)
    client = make_client(api_key)

    # 프레임 로드: (timestamp, jpeg_bytes)
    frame_data: list[tuple[float, bytes]] = []
    for ts in timestamps:
        filename = f"frame_{ts:.2f}.jpg"
        filepath = frames_path / filename
        if not filepath.exists():
            logger.warning("프레임 파일 없음: %s", filepath)
            continue
        frame_data.append((ts, filepath.read_bytes()))

    logger.info("P4 CLASSIFY: %d 프레임 로드, %d 배치", len(frame_data), -(-len(frame_data) // BATCH_SIZE))

    # 배치 분할 및 순차 처리 (usage 누적)
    all_frames: list[ClassifyFrame] = []
    total_input = 0
    total_output = 0
    for i in range(0, len(frame_data), BATCH_SIZE):
        batch = frame_data[i : i + BATCH_SIZE]
        batch_num = i // BATCH_SIZE + 1
        total_batches = -(-len(frame_data) // BATCH_SIZE)
        logger.info("  배치 %d/%d (%d장)...", batch_num, total_batches, len(batch))

        result, batch_usage = await _classify_batch(client, batch, prompt=prompt)
        all_frames.extend(result)
        total_input += batch_usage.get("input_tokens", 0)
        total_output += batch_usage.get("output_tokens", 0)

        # 마지막 배치가 아니면 딜레이
        if i + BATCH_SIZE < len(frame_data):
            await asyncio.sleep(BATCH_DELAY)

    # timestamp 순 정렬
    all_frames.sort(key=lambda f: f.timestamp)
    logger.info("P4 CLASSIFY 완료: %d 프레임 분류", len(all_frames))

    usage = {"input_tokens": total_input, "output_tokens": total_output, "model": MODEL}
    return ClassifyOutput(frames=all_frames), usage
