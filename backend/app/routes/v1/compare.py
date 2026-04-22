"""
WakaLab API v1 - Compare 엔드포인트
기존 compare 라우터를 래핑
"""

from app.routes.compare import router

# 기존 라우터를 그대로 재export
__all__ = ["router"]