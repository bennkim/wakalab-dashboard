"""
WakaLab API v1 - Guide 엔드포인트
기존 guide 라우터를 래핑
"""

from app.routes.guide import router

# 기존 라우터를 그대로 재export
__all__ = ["router"]