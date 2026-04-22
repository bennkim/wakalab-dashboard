"""Radar feature — channel management, reel feed, collection triggers, search, and trending.

3개 서브 라우터를 하나의 APIRouter로 merge.
"""

from fastapi import APIRouter

from app.routes.radar.channels import router as channels_router
from app.routes.radar.feed import router as feed_router
from app.routes.radar.search import router as search_router

router = APIRouter(prefix="/radar")

router.include_router(channels_router)
router.include_router(feed_router)
router.include_router(search_router)
