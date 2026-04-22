"""
WakaLab API v1 - Jobs 엔드포인트
기존 jobs 라우터를 래핑
"""

from app.routes.jobs import router

# 기존 라우터를 그대로 재export
__all__ = ["router"]