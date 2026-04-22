"""
WakaLab API v1 - Library 엔드포인트
기존 library 라우터를 래핑
"""

from app.routes.library import router

# 기존 라우터를 그대로 재export
__all__ = ["router"]