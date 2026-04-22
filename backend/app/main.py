from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from pydantic import ValidationError

from app.config import ALLOWED_ORIGINS
from app.limiter import limiter
from app.middleware.errors import ErrorHandlerMiddleware, http_exception_handler, validation_exception_handler
from app.routes import admin_api, analyze, compare, contact, entities, guide, insights, internal, jobs, library, onboarding, quota, radar, stats, waitlist
from app.routes.v1 import v1_router
from app.routes.v1 import v1_router

app = FastAPI(title="WakaLab API", version="0.2.0", docs_url="/docs")
app.state.limiter = limiter

# 에러 핸들러 등록
app.add_exception_handler(HTTPException, http_exception_handler)
app.add_exception_handler(ValidationError, validation_exception_handler)
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

# 에러 미들웨어 등록
app.add_middleware(ErrorHandlerMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 기존 API 라우터 (하위 호환성)
app.include_router(analyze.router, prefix="/api")
app.include_router(jobs.router, prefix="/api")
app.include_router(waitlist.router, prefix="/api")
app.include_router(radar.router, prefix="/api")
app.include_router(library.router, prefix="/api")
app.include_router(insights.router, prefix="/api")
app.include_router(stats.router, prefix="/api")
app.include_router(guide.router, prefix="/api")
app.include_router(entities.router, prefix="/api")
app.include_router(quota.router, prefix="/api")
app.include_router(compare.router, prefix="/api")
app.include_router(contact.router, prefix="/api")
app.include_router(onboarding.router, prefix="/api")
app.include_router(internal.router, prefix="/api/internal")
app.include_router(admin_api.router, prefix="/api/admin")
app.include_router(v1_router, prefix="/api/v1")

# v1 API 라우터
app.include_router(v1_router, prefix="/api/v1")


@app.get("/api/health")
async def health():
    checks = {"api": "ok"}
    # Supabase 연결 확인
    try:
        from app.services.storage import _supabase
        sb = _supabase()
        sb.table("jobs").select("id").limit(1).execute()
        checks["supabase"] = "ok"
    except Exception as e:
        checks["supabase"] = f"error: {str(e)[:100]}"

    overall = "ok" if all(v == "ok" for v in checks.values()) else "degraded"
    return {"status": overall, "checks": checks}
