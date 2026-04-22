"""
WakaLab API v1 - Analyze 엔드포인트
기존 analyze 라우터를 래핑
"""

from app.routes.analyze import router

# 기존 라우터를 그대로 재export
__all__ = ["router"]