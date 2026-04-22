"""Retry helpers for Gemini API transient errors (429, 500, 503)."""

import logging
import time
from typing import Sequence

logger = logging.getLogger(__name__)

# Default backoff delays in seconds (attempt 1 → 5s, attempt 2 → 10s)
DEFAULT_DELAYS: Sequence[float] = (5, 10)
MAX_RETRIES = 2  # plus initial attempt = 3 total


def is_retryable_error(exc: Exception) -> bool:
    """Return True if the exception is a transient Gemini API error worth retrying.

    Matches:
      - google.api_core.exceptions with .code in (429, 500, 503)
      - httpx / requests responses with those status codes in the message
      - Generic exceptions whose message contains the status codes
    """
    # google-api-core style: has .code or .grpc_status_code
    code = getattr(exc, "code", None)
    if code is not None:
        try:
            code_int = int(code)
        except (TypeError, ValueError):
            code_int = None
        if code_int in (429, 500, 503):
            return True

    # HTTP status code in .status_code attribute (httpx, requests)
    status = getattr(exc, "status_code", None)
    if status in (429, 500, 503):
        return True

    # Fallback: check string representation
    msg = str(exc).lower()
    retryable_patterns = (
        "429",
        "500",
        "503",
        "resource exhausted",
        "quota exceeded",
        "internal server error",
        "service unavailable",
        "rate limit",
        "too many requests",
        "overloaded",
    )
    return any(p in msg for p in retryable_patterns)


def retry_on_gemini_error(
    fn,
    *args,
    max_retries: int = MAX_RETRIES,
    delays: Sequence[float] = DEFAULT_DELAYS,
    label: str = "operation",
    **kwargs,
):
    """Call fn(*args, **kwargs) with retry on transient Gemini errors.

    Returns the result of fn on success.
    Raises the last exception if all retries are exhausted.
    Non-retryable errors are raised immediately.
    """
    last_exc: Exception | None = None
    for attempt in range(1 + max_retries):
        try:
            return fn(*args, **kwargs)
        except Exception as exc:
            last_exc = exc
            if not is_retryable_error(exc):
                logger.error(
                    "[retry:%s] Non-retryable error on attempt %d/%d: %s",
                    label, attempt + 1, 1 + max_retries, exc,
                )
                raise

            if attempt < max_retries:
                delay = delays[attempt] if attempt < len(delays) else delays[-1]
                logger.warning(
                    "[retry:%s] Retryable error on attempt %d/%d, retrying in %.0fs: %s",
                    label, attempt + 1, 1 + max_retries, delay, exc,
                )
                # NOTE: worker.py가 동기 컨텍스트(asyncio.run)에서 호출하므로 time.sleep OK.
                # async 워커 전환 시 asyncio.sleep으로 변경 필요.
                time.sleep(delay)
            else:
                logger.error(
                    "[retry:%s] All %d attempts exhausted. Last error: %s",
                    label, 1 + max_retries, exc,
                )
    raise last_exc  # type: ignore[misc]


async def async_retry_on_gemini_error(
    coro_fn,
    *args,
    max_retries: int = MAX_RETRIES,
    delays: Sequence[float] = DEFAULT_DELAYS,
    label: str = "operation",
    **kwargs,
):
    """Async version: call await coro_fn(*args, **kwargs) with retry on transient Gemini errors."""
    import asyncio as _asyncio

    last_exc: Exception | None = None
    for attempt in range(1 + max_retries):
        try:
            return await coro_fn(*args, **kwargs)
        except Exception as exc:
            last_exc = exc
            if not is_retryable_error(exc):
                logger.error(
                    "[retry:%s] Non-retryable error on attempt %d/%d: %s",
                    label, attempt + 1, 1 + max_retries, exc,
                )
                raise

            if attempt < max_retries:
                delay = delays[attempt] if attempt < len(delays) else delays[-1]
                logger.warning(
                    "[retry:%s] Retryable error on attempt %d/%d, retrying in %.0fs: %s",
                    label, attempt + 1, 1 + max_retries, delay, exc,
                )
                await _asyncio.sleep(delay)
            else:
                logger.error(
                    "[retry:%s] All %d attempts exhausted. Last error: %s",
                    label, 1 + max_retries, exc,
                )
    raise last_exc  # type: ignore[misc]
