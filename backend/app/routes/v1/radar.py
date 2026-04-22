"""
WakaLab API v1 - Radar 엔드포인트
기존 radar 라우터를 래핑
"""

from app.routes.radar import router

# 기존 라우터를 그대로 재export
__all__ = ["router"]