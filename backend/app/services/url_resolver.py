"""Social media URL → 직접 비디오 URL 리졸버.

플랫폼별로 다른 RapidAPI를 사용한다:

- TikTok: `tiktok-video-no-watermark2.p.rapidapi.com` (Yi05)
  - GET / ?url=<tiktok_url>&hd=1
  - Response: { code: 0, data: { play, wmplay, hdplay, ... } }

- YouTube: `yt-api.p.rapidapi.com` (ytjar)
  - GET /dl?id=<video_id>
  - Response: { formats: [{ url, mimeType, qualityLabel, ... }, ...], adaptiveFormats: [...] }

- 그 외(Instagram/Facebook): `social-media-video-downloader.p.rapidapi.com` (dev132)
  - 별도 구독 필요
"""

from __future__ import annotations

import asyncio
import logging
import re
from urllib.parse import urlparse

import httpx

from app.config import RAPIDAPI_KEY

logger = logging.getLogger(__name__)

# TikTok 전용
TIKTOK_HOST = "tiktok-video-no-watermark2.p.rapidapi.com"
TIKTOK_URL = f"https://{TIKTOK_HOST}/"

# YouTube 전용
YOUTUBE_HOST = "yt-api.p.rapidapi.com"
YOUTUBE_DL_URL = f"https://{YOUTUBE_HOST}/dl"

# Instagram 전용 (Instagram Looter v2 — 이미 구독됨)
INSTAGRAM_HOST = "instagram-looter2.p.rapidapi.com"

# 그 외 SNS 통합 (Instagram/Facebook)
GENERIC_HOST = "social-media-video-downloader.p.rapidapi.com"
GENERIC_URL = f"https://{GENERIC_HOST}/smvd/get/all"

SOCIAL_DOMAINS = (
    "youtube.com", "youtu.be", "m.youtube.com",
    "tiktok.com", "vm.tiktok.com", "vt.tiktok.com",
    "instagram.com", "instagr.am",
    "facebook.com", "fb.watch",
)
TIKTOK_DOMAINS = ("tiktok.com", "vm.tiktok.com", "vt.tiktok.com")
YOUTUBE_DOMAINS = ("youtube.com", "youtu.be", "m.youtube.com")
INSTAGRAM_DOMAINS = ("instagram.com", "instagr.am")


def _hostname(url: str) -> str:
    try:
        host = urlparse(url).hostname or ""
    except Exception:
        return ""
    return host.lower().lstrip("www.")


def is_social_url(url: str) -> bool:
    """social media 페이지 URL인지 (직접 mp4 링크 X)."""
    host = _hostname(url)
    return any(host == d or host.endswith("." + d) for d in SOCIAL_DOMAINS)


def is_tiktok_url(url: str) -> bool:
    host = _hostname(url)
    return any(host == d or host.endswith("." + d) for d in TIKTOK_DOMAINS)


def is_youtube_url(url: str) -> bool:
    host = _hostname(url)
    return any(host == d or host.endswith("." + d) for d in YOUTUBE_DOMAINS)


def is_instagram_url(url: str) -> bool:
    host = _hostname(url)
    return any(host == d or host.endswith("." + d) for d in INSTAGRAM_DOMAINS)


def _extract_instagram_shortcode(url: str) -> str | None:
    """Instagram URL에서 shortcode 추출. 지원 패턴:
    - /reel/<code>/, /p/<code>/, /tv/<code>/, /reels/<code>/
    """
    m = re.search(r"/(?:reel|reels|p|tv)/([A-Za-z0-9_-]+)", url)
    return m.group(1) if m else None


def _extract_youtube_id(url: str) -> str | None:
    """YouTube URL에서 video ID 추출."""
    try:
        parsed = urlparse(url)
        host = (parsed.hostname or "").lower().lstrip("www.")
        # youtu.be/<id>
        if host == "youtu.be":
            return parsed.path.lstrip("/").split("/")[0] or None
        # youtube.com/watch?v=<id>
        if "youtube.com" in host:
            from urllib.parse import parse_qs
            qs = parse_qs(parsed.query)
            if "v" in qs:
                return qs["v"][0]
            # /shorts/<id>, /embed/<id>, /v/<id>
            m = re.match(r"^/(shorts|embed|v)/([^/?]+)", parsed.path)
            if m:
                return m.group(2)
    except Exception:
        pass
    return None


def is_direct_video(url: str) -> bool:
    """URL 경로가 직접 비디오 파일 확장자로 끝나는지."""
    path = (urlparse(url).path or "").lower()
    return bool(re.search(r"\.(mp4|mov|webm|m4v)(\?|$)", path))


class UrlResolverError(Exception):
    pass


async def _resolve_tiktok(url: str) -> dict:
    """TikTok URL → {video_url, title, thumbnail_url, channel_name}."""
    headers = {
        "x-rapidapi-key": RAPIDAPI_KEY,
        "x-rapidapi-host": TIKTOK_HOST,
    }
    params = {"url": url, "hd": "1"}
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.get(TIKTOK_URL, headers=headers, params=params)
    except httpx.RequestError as e:
        raise UrlResolverError(f"TikTok API 호출 실패: {str(e)[:120]}")

    if resp.status_code in (401, 403):
        raise UrlResolverError("TikTok API 인증 실패 — RapidAPI 구독 확인 필요")
    if resp.status_code == 429:
        raise UrlResolverError("TikTok API 사용량 한도 초과")
    if resp.status_code >= 400:
        raise UrlResolverError(f"TikTok API HTTP {resp.status_code}")

    try:
        data = resp.json()
    except Exception:
        raise UrlResolverError("TikTok API 응답 파싱 실패")

    if data.get("code") not in (0, None):
        raise UrlResolverError(f"TikTok API 응답 오류: {data.get('msg', 'unknown')}")

    payload = data.get("data") or {}
    direct = payload.get("hdplay") or payload.get("play") or payload.get("wmplay")
    if not direct:
        raise UrlResolverError("TikTok 응답에 비디오 URL 없음")

    author = payload.get("author") or {}
    return {
        "video_url": direct,
        "title": payload.get("title") or "",
        "thumbnail_url": payload.get("origin_cover") or payload.get("cover") or "",
        "channel_name": author.get("nickname") or author.get("unique_id") or "",
    }


async def _resolve_generic(url: str) -> dict:
    """YouTube/Instagram/Facebook → social-media-video-downloader."""
    headers = {
        "x-rapidapi-key": RAPIDAPI_KEY,
        "x-rapidapi-host": GENERIC_HOST,
        "Content-Type": "application/json",
    }
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(GENERIC_URL, headers=headers, json={"url": url})
    except httpx.RequestError as e:
        raise UrlResolverError(f"RapidAPI 호출 실패: {str(e)[:120]}")

    if resp.status_code in (401, 403):
        raise UrlResolverError("RapidAPI 인증 실패 — 키/구독 확인 필요")
    if resp.status_code == 429:
        raise UrlResolverError("RapidAPI 사용량 한도 초과")
    if resp.status_code >= 400:
        raise UrlResolverError(f"RapidAPI HTTP {resp.status_code}")

    try:
        data = resp.json()
    except Exception:
        raise UrlResolverError("RapidAPI 응답 파싱 실패")

    if not data.get("success", True):
        raise UrlResolverError(f"링크 해석 실패: {data.get('message', 'unknown')}")

    links = data.get("links") or []
    video_links = [
        l for l in links
        if isinstance(l, dict)
        and not l.get("isAudio", False)
        and (l.get("type") in (None, "video", "mp4") or "mp4" in str(l.get("link", "")).lower())
    ]
    if not video_links:
        raise UrlResolverError("다운로드 가능한 비디오 링크를 찾지 못함")

    def quality_score(item: dict) -> int:
        q = str(item.get("quality") or "").lower()
        if "720" in q: return 100
        if "480" in q: return 90
        if "1080" in q: return 80
        if "360" in q: return 70
        return 50

    video_links.sort(key=quality_score, reverse=True)
    direct = video_links[0].get("link") or video_links[0].get("url")
    if not direct:
        raise UrlResolverError("응답에 link 필드 없음")
    return {
        "video_url": direct,
        "title": data.get("title") or "",
        "thumbnail_url": data.get("picture") or data.get("thumbnail") or "",
        "channel_name": data.get("author") or "",
    }


async def _resolve_youtube(url: str) -> dict:
    """YouTube URL → {video_url, title, thumbnail_url, channel_name}.

    1순위: yt-dlp (서버에서 직접 추출 — 가장 안정적)
    2순위: RapidAPI yt-api (폴백)
    """
    # ── 1순위: yt-dlp
    try:
        result = await _resolve_youtube_ytdlp(url)
        if result and result.get("video_url"):
            logger.info("YouTube resolved via yt-dlp")
            return result
    except Exception as e:
        logger.warning("yt-dlp failed, falling back to RapidAPI: %s", str(e)[:120])

    # ── 2순위: RapidAPI
    return await _resolve_youtube_rapidapi(url)


async def _resolve_youtube_ytdlp(url: str) -> dict:
    """yt-dlp 라이브러리로 YouTube 영상 URL 추출."""
    import yt_dlp

    ydl_opts = {
        "format": "best[ext=mp4][height<=720]/best[ext=mp4]/best",
        "quiet": True,
        "no_warnings": True,
        "extract_flat": False,
        "skip_download": True,
    }

    def _extract():
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=False)
            if not info:
                return None
            return {
                "video_url": info.get("url") or info.get("webpage_url") or "",
                "title": info.get("title") or "",
                "thumbnail_url": info.get("thumbnail") or "",
                "channel_name": info.get("uploader") or info.get("channel") or "",
            }

    # yt-dlp는 동기 라이브러리이므로 스레드에서 실행
    return await asyncio.to_thread(_extract)


async def _resolve_youtube_rapidapi(url: str) -> dict:
    """RapidAPI yt-api 폴백."""
    video_id = _extract_youtube_id(url)
    if not video_id:
        raise UrlResolverError("YouTube video ID 추출 실패")

    headers = {
        "x-rapidapi-key": RAPIDAPI_KEY,
        "x-rapidapi-host": YOUTUBE_HOST,
    }
    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.get(YOUTUBE_DL_URL, headers=headers, params={"id": video_id})
    except httpx.RequestError as e:
        raise UrlResolverError(f"YouTube API 호출 실패: {str(e)[:120]}")

    if resp.status_code in (401, 403):
        raise UrlResolverError("YouTube API 인증 실패 — RapidAPI 구독 확인 필요")
    if resp.status_code == 429:
        raise UrlResolverError("YouTube API 사용량 한도 초과")
    if resp.status_code >= 400:
        raise UrlResolverError(f"YouTube API HTTP {resp.status_code}")

    try:
        data = resp.json()
    except Exception:
        raise UrlResolverError("YouTube API 응답 파싱 실패")

    formats = data.get("formats") or []
    progressive = [
        f for f in formats
        if isinstance(f, dict)
        and f.get("url")
        and "video" in str(f.get("mimeType", "")).lower()
        and "mp4" in str(f.get("mimeType", "")).lower()
    ]

    def quality_score(f: dict) -> int:
        q = str(f.get("qualityLabel") or "").lower()
        if "1080" in q: return 100
        if "720" in q: return 90
        if "480" in q: return 80
        if "360" in q: return 70
        return 50

    thumbs = data.get("thumbnail") or []
    thumbnail_url = ""
    if isinstance(thumbs, list) and thumbs:
        try:
            thumbnail_url = max(thumbs, key=lambda x: (x.get("width") or 0)).get("url", "") or ""
        except Exception:
            thumbnail_url = thumbs[0].get("url", "") if isinstance(thumbs[0], dict) else ""
    meta = {
        "title": data.get("title") or "",
        "thumbnail_url": thumbnail_url,
        "channel_name": data.get("channelTitle") or data.get("author") or "",
    }

    progressive.sort(key=quality_score, reverse=True)
    if progressive:
        return {"video_url": progressive[0]["url"], **meta}

    adaptive = data.get("adaptiveFormats") or []
    adaptive_video = [
        f for f in adaptive
        if isinstance(f, dict)
        and f.get("url")
        and "video" in str(f.get("mimeType", "")).lower()
        and "mp4" in str(f.get("mimeType", "")).lower()
    ]
    adaptive_video.sort(key=quality_score, reverse=True)
    if adaptive_video:
        return {"video_url": adaptive_video[0]["url"], **meta}

    raise UrlResolverError("YouTube 응답에서 다운로드 가능한 mp4 형식을 찾지 못함")


async def _resolve_instagram(url: str) -> dict:
    """Instagram Reel/Post URL → mp4 URL via Instagram Looter v2.

    여러 엔드포인트를 시도 (API에 따라 다름):
      1) GET /post?link=<url>
      2) GET /post-info?shortcode=<code>
      3) GET /media?shortcode=<code>
    """
    headers = {
        "x-rapidapi-key": RAPIDAPI_KEY,
        "x-rapidapi-host": INSTAGRAM_HOST,
    }
    shortcode = _extract_instagram_shortcode(url)
    base = f"https://{INSTAGRAM_HOST}"
    candidates = [
        ("/post", {"link": url}),
        ("/post", {"url": url}),
        ("/post-info", {"shortcode": shortcode} if shortcode else None),
        ("/media", {"shortcode": shortcode} if shortcode else None),
        ("/media-info", {"shortcode": shortcode} if shortcode else None),
    ]
    last_err = "no endpoint matched"
    async with httpx.AsyncClient(timeout=30.0) as client:
        for path, params in candidates:
            if params is None:
                continue
            try:
                resp = await client.get(f"{base}{path}", headers=headers, params=params)
            except httpx.RequestError as e:
                last_err = f"{path}: {e}"
                continue
            if resp.status_code in (401, 403):
                raise UrlResolverError("Instagram API 인증 실패 — 키/구독 확인 필요")
            if resp.status_code == 429:
                raise UrlResolverError("Instagram API 사용량 한도 초과")
            if resp.status_code == 404:
                last_err = f"{path}: 404"
                continue
            if resp.status_code >= 400:
                last_err = f"{path}: HTTP {resp.status_code}"
                continue
            try:
                data = resp.json()
            except Exception:
                last_err = f"{path}: parse fail"
                continue

            # 응답 구조 다양 — video_versions / video_url / play / src 등 모두 시도
            video_url = (
                _ig_extract_video(data)
                or _ig_extract_video(data.get("data") or {})
                or _ig_extract_video(data.get("media") or {})
                or _ig_extract_video((data.get("items") or [{}])[0])
            )
            if video_url:
                # 메타 추출
                node = data.get("data") or data.get("media") or data
                if isinstance(node.get("items"), list) and node["items"]:
                    node = node["items"][0]
                caption = node.get("caption")
                title = ""
                if isinstance(caption, dict):
                    title = caption.get("text", "")[:120]
                elif isinstance(caption, str):
                    title = caption[:120]
                thumb = ""
                img = node.get("image_versions2") or {}
                if isinstance(img, dict):
                    cands = img.get("candidates") or []
                    if cands:
                        thumb = cands[0].get("url", "")
                if not thumb:
                    thumb = node.get("display_url", "") or node.get("thumbnail_url", "")
                owner = node.get("owner") or node.get("user") or {}
                channel = owner.get("username", "") if isinstance(owner, dict) else ""
                return {
                    "video_url": video_url,
                    "title": title,
                    "thumbnail_url": thumb,
                    "channel_name": channel,
                }
            last_err = f"{path}: no video field"
    raise UrlResolverError(f"Instagram 해석 실패: {last_err}")


def _ig_extract_video(node) -> str:
    if not isinstance(node, dict):
        return ""
    # 우선순위: video_versions[].url > video_url > play > src
    vv = node.get("video_versions")
    if isinstance(vv, list) and vv:
        v0 = vv[0] if isinstance(vv[0], dict) else None
        if v0 and v0.get("url"):
            return v0["url"]
    for k in ("video_url", "play", "playAddr", "src", "video"):
        v = node.get(k)
        if isinstance(v, str) and v.startswith("http"):
            return v
    return ""


async def resolve_video_url(url: str) -> dict:
    """social URL → {video_url, title, thumbnail_url, channel_name}."""
    if not RAPIDAPI_KEY:
        raise UrlResolverError("RAPIDAPI_KEY가 설정되지 않았습니다.")
    if is_tiktok_url(url):
        return await _resolve_tiktok(url)
    if is_youtube_url(url):
        return await _resolve_youtube(url)
    if is_instagram_url(url):
        return await _resolve_instagram(url)
    return await _resolve_generic(url)
