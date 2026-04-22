"""Role-based permission middleware."""

from fastapi import HTTPException, Request, Depends

from app.auth import get_current_user
from app.services.quota import get_or_create_quota

# 플랜별 권한 정의
ROLE_PERMISSIONS: dict[str, list[str]] = {
    "free": [
        "analyze:run", "compare:run", "library:read", "radar:read",
        "guide:read", "script:read", "history:read",
    ],
    "pro": [
        "analyze:run", "compare:run", "library:read", "radar:read",
        "radar:run", "guide:read", "guide:run", "script:read",
        "script:run", "history:read", "export:pdf",
    ],
    "max": [
        "analyze:run", "compare:run", "library:read", "radar:read",
        "radar:run", "guide:read", "guide:run", "script:read",
        "script:run", "history:read", "export:pdf",
        "api:access", "bulk:analyze",
    ],
    "ultra": ["*user"],  # 모든 user 기능 + team/brand
    "enterprise": ["*admin"],  # 관리자 대시보드 포함
    "god": ["*"],
}


def has_permission(plan: str, permission: str) -> bool:
    """플랜이 해당 권한을 가지고 있는지 확인."""
    perms = ROLE_PERMISSIONS.get(plan, ROLE_PERMISSIONS["free"])
    if "*" in perms:
        return True
    if "*user" in perms and not permission.startswith("admin:"):
        return True
    if "*admin" in perms:
        return True
    return permission in perms


async def get_current_user_with_plan(request: Request) -> dict:
    """현재 사용자 + plan 조회."""
    user = await get_current_user(request)
    quota = get_or_create_quota(user["id"])
    user["plan"] = quota.get("plan", "free")
    return user


def require_permission(permission: str):
    """API 라우트에 권한 체크 Depends.

    사용법:
        @router.get("/some-endpoint")
        async def endpoint(user = require_permission("guide:run")):
            ...
    """
    def dependency(user: dict = Depends(get_current_user_with_plan)):
        if not has_permission(user["plan"], permission):
            raise HTTPException(
                status_code=403,
                detail={
                    "error": "permission_denied",
                    "permission": permission,
                    "plan": user["plan"],
                    "upgrade_to": _suggest_plan(permission),
                },
            )
        return user
    return Depends(dependency)


def _suggest_plan(permission: str) -> str:
    """이 권한을 얻으려면 어떤 플랜이 필요한지."""
    for plan in ["free", "pro", "max", "ultra", "enterprise"]:
        if has_permission(plan, permission):
            return plan
    return "enterprise"
