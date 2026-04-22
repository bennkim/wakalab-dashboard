"""
WakaLab API v1 라우터
기존 라우터를 import해서 v1 네임스페이스에 포함
"""

from fastapi import APIRouter

# 기존 라우터들을 import
from app.routes import analyze, jobs, library, guide, stats, compare, radar

# v1 전용 라우터들을 import
from app.routes.v1 import pipeline

# v1 라우터 생성
v1_router = APIRouter()

# 기존 라우터들을 v1에 포함
v1_router.include_router(analyze.router, tags=["analyze"])
v1_router.include_router(jobs.router, tags=["jobs"])
v1_router.include_router(library.router, tags=["library"])
v1_router.include_router(guide.router, tags=["guide"])
v1_router.include_router(stats.router, tags=["stats"])
v1_router.include_router(compare.router, tags=["compare"])
v1_router.include_router(radar.router, tags=["radar"])

# v1 전용 라우터들 포함
v1_router.include_router(pipeline.router, tags=["pipeline"])