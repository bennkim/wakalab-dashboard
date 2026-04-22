"""
WakaLab API v1 - Stats 엔드포인트
기존 stats 라우터를 래핑
"""

from app.routes.stats import router

# 기존 라우터를 그대로 재export
__all__ = ["router"]