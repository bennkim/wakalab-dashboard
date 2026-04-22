# R59: Role + Permission 레이어 구축

## 배경
- 현재 quota 시스템(6등급 플랜)은 완성되어 있음 (check_quota, increment_quota, PLAN_LIMITS)
- 하지만 **백엔드에 권한 미들웨어가 없고**, **프론트에 role 기반 UI 제어가 없음**
- 사용자 0명인 지금 구조를 잡아두면, B2B/Pro 도입 시 코드 변경 최소화

## 목표
1. 백엔드: `@require_permission` 데코레이터 — API별 권한 체크 일원화
2. 프론트: `usePermission()` 훅 + `can()` 함수 — UI 잠금/표시 제어
3. plan → role → permissions 매핑 한 곳에서 관리

---

## Phase 1: 권한 정의 (공통 상수)

### 권한 매핑 테이블
```
ROLE_PERMISSIONS = {
  "free": [
    "analyze:run",
    "compare:run",
    "library:read",
    "radar:read",
    "guide:read",
    "script:read",
    "history:read",
  ],
  "pro": [
    ...free 전부 +
    "guide:run",
    "script:run",
    "export:pdf",
    "radar:run",
  ],
  "max": [
    ...pro 전부 +
    "api:access",
    "bulk:analyze",
  ],
  "ultra": [
    ...max 전부 +
    "team:manage",
    "brand:manage",
  ],
  "enterprise": [
    ...ultra 전부 +
    "admin:dashboard",
    "api:unlimited",
    "sso:access",
  ],
  "god": ["*"],  # 전체 접근
}
```

### plan과 role의 관계
- 현재는 plan = role (1:1 매핑)
- user_quotas.plan이 곧 role
- 별도 role 필드 불필요 (plan이 role 역할)

---

## Phase 2: 백엔드 권한 미들웨어

### 파일: `backend/app/middleware/permissions.py` (신규)

```python
"""Role-based permission middleware."""
from functools import wraps
from fastapi import HTTPException, Request, Depends
from app.auth import get_current_user
from app.services.quota import get_or_create_quota

# 플랜별 권한 정의
ROLE_PERMISSIONS: dict[str, list[str]] = {
    "free":       ["analyze:run", "compare:run", "library:read", "radar:read", "guide:read", "script:read", "history:read"],
    "pro":        ["analyze:run", "compare:run", "library:read", "radar:read", "radar:run", "guide:read", "guide:run", "script:read", "script:run", "history:read", "export:pdf"],
    "max":        ["analyze:run", "compare:run", "library:read", "radar:read", "radar:run", "guide:read", "guide:run", "script:read", "script:run", "history:read", "export:pdf", "api:access", "bulk:analyze"],
    "ultra":      ["*user"],  # 모든 user 기능 + team/brand
    "enterprise": ["*admin"],  # 관리자 대시보드 포함
    "god":        ["*"],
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

def get_user_with_plan(user: dict, quota_row: dict) -> dict:
    """user dict에 plan 정보 추가."""
    user["plan"] = quota_row.get("plan", "free")
    return user

async def get_current_user_with_plan(request: Request) -> dict:
    """현재 사용자 + plan 조회."""
    user = await get_current_user(request)
    quota = get_or_create_quota(user["id"])
    user["plan"] = quota.get("plan", "free")
    return user

def require_permission(permission: str):
    """API 라우트에 권한 체크 데코레이터.
    
    사용법:
        @router.get("/some-endpoint")
        @require_permission("guide:run")
        async def endpoint(user: dict = Depends(get_current_user_with_plan)):
            ...
    
    또는 Depends 방식:
        def check_guide_run(user = Depends(get_current_user_with_plan)):
            if not has_permission(user["plan"], "guide:run"):
                raise HTTPException(403, {"error": "permission_denied", "required": "guide:run", "plan": user["plan"]})
            return user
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
```

### 기존 라우트 적용 (점진적)
기존 check_quota 패턴은 그대로 유지하되, 새 API부터 require_permission 사용.
기존 라우트는 이번에 바꾸지 않음 (regression 방지).

적용 예시 (기존 코드 변경 없이 새 방식 보여주기):
```python
# backend/app/routes/guide.py — 기존
@router.post("/guide")
async def create_guide(body: GuideRequest, user: dict = Depends(get_current_user)):
    exceeded = check_quota(user["id"], "script")  # 기존 방식 유지
    ...

# 새 API 예시 (향후)
@router.post("/api/v2/guide")
async def create_guide_v2(body: GuideRequest, user = require_permission("guide:run")):
    # 권한 체크 자동 완료, quota는 별도 체크
    exceeded = check_quota(user["id"], "script")
    ...
```

---

## Phase 3: 백엔드 /api/me 확장

### 파일: `backend/app/routes/quota.py` 수정

GET /api/me (또는 기존 GET /api/quota 확장):
```python
@router.get("/me")
async def get_me(user: dict = Depends(get_current_user_with_plan)):
    """현재 사용자 정보 + plan + permissions + quotas."""
    row = get_or_create_quota(user["id"])
    plan = row.get("plan", "free")
    perms = ROLE_PERMISSIONS.get(plan, ROLE_PERMISSIONS["free"])
    
    return {
        "user_id": user["id"],
        "email": user["email"],
        "plan": plan,
        "permissions": perms,
        "quotas": row["quotas"],
        "reset_at": row["reset_at"],
    }
```

---

## Phase 4: 프론트 권한 훅

### 파일: `frontend/src/hooks/usePermission.ts` (신규)

```typescript
import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../lib/api';

interface UserPlan {
  plan: string;
  permissions: string[];
  quotas: Record<string, { base: number; bonus: number; used: number }>;
}

export function usePermission() {
  const { user, session } = useAuth();
  const [planInfo, setPlanInfo] = useState<UserPlan | null>(null);

  useEffect(() => {
    if (!session) { setPlanInfo(null); return; }
    api.get('/me').then(res => setPlanInfo(res.data)).catch(() => {});
  }, [session]);

  const can = useCallback((permission: string): boolean => {
    if (!planInfo) return false;
    const perms = planInfo.permissions;
    if (perms.includes('*')) return true;
    if (perms.includes('*user') && !permission.startsWith('admin:')) return true;
    if (perms.includes('*admin')) return true;
    return perms.includes(permission);
  }, [planInfo]);

  const remaining = useCallback((feature: string): number | null => {
    if (!planInfo) return null;
    const q = planInfo.quotas[feature];
    if (!q) return null;
    return (q.base + q.bonus) - q.used;
  }, [planInfo]);

  return {
    plan: planInfo?.plan ?? 'free',
    can,
    remaining,
    planInfo,
  };
}
```

### 사용 예시 (기존 코드에 적용하지 않음, 예시만)
```tsx
function GuidePage() {
  const { can, remaining } = usePermission();
  
  return (
    <div>
      <button 
        disabled={!can('guide:run')}
        onClick={handleCreate}
      >
        가이드 생성 {!can('guide:run') && '🔒 Pro'}
      </button>
      {remaining('guide') !== null && (
        <p>남은 횟수: {remaining('guide')}</p>
      )}
    </div>
  );
}
```

---

## Phase 5: 프론트 PermissionGate 컴포넌트

### 파일: `frontend/src/components/PermissionGate.tsx` (신규)

```typescript
/**
 * 권한 기반 조건부 렌더링 컴포넌트.
 * 
 * <PermissionGate permission="guide:run" fallback={<UpgradeBanner />}>
 *   <GuidePage />
 * </PermissionGate>
 */
interface Props {
  permission: string;
  children: React.ReactNode;
  fallback?: React.ReactNode;  // 권한 없을 때 표시할 UI (기본: 업그레이드 배너)
}

export default function PermissionGate({ permission, children, fallback }: Props) {
  const { can, plan } = usePermission();
  
  if (can(permission)) return <>{children}</>;
  
  if (fallback) return <>{fallback}</>;
  
  // 기본 fallback: 업그레이드 유도
  return <UpgradeBanner permission={permission} currentPlan={plan} />;
}
```

### 파일: `frontend/src/components/UpgradeBanner.tsx` (신규)

간단한 업그레이드 유도 배너:
```
┌─────────────────────────────────┐
│ 🔒 이 기능은 Pro 플랜부터       │
│    사용할 수 있습니다.           │
│                                 │
│    [플랜 업그레이드 →]           │
└─────────────────────────────────┘
```

i18n 키 추가: ko/en/ja
- upgrade.title
- upgrade.description  
- upgrade.button
- upgrade.currentPlan
- upgrade.requiredPlan

---

## 수정 파일 요약

| Phase | 파일 | 유형 |
|-------|------|------|
| P2 | `backend/app/middleware/__init__.py` | 신규 |
| P2 | `backend/app/middleware/permissions.py` | 신규 |
| P3 | `backend/app/routes/quota.py` | 수정 (GET /me 추가) |
| P4 | `frontend/src/hooks/usePermission.ts` | 신규 |
| P5 | `frontend/src/components/PermissionGate.tsx` | 신규 |
| P5 | `frontend/src/components/UpgradeBanner.tsx` | 신규 |
| P5 | `frontend/src/locales/ko.json` | 수정 (upgrade 키) |
| P5 | `frontend/src/locales/en.json` | 수정 (upgrade 키) |
| P5 | `frontend/src/locales/ja.json` | 수정 (upgrade 키) |

## 변경하지 않는 것 (중요!)
- 기존 라우트의 check_quota / increment_quota 패턴 유지
- 기존 AuthContext 구조 유지
- 기존 ProUpgradeModal 유지
- 기존 PricingSection 유지
- 기존 quota.py의 PLAN_LIMITS / check_quota / increment_quota 유지

## 완료 기준
- [ ] `backend/app/middleware/permissions.py` — ROLE_PERMISSIONS + has_permission + require_permission
- [ ] GET /api/me — user_id + plan + permissions + quotas 반환
- [ ] `usePermission()` 훅 — can() + remaining() 함수
- [ ] `PermissionGate` 컴포넌트 — 권한 없으면 업그레이드 배너
- [ ] `UpgradeBanner` 컴포넌트 — i18n 3개 언어
- [ ] npm run build 통과
- [ ] python3 -m py_compile 통과
- [ ] 기존 기능 regression 없음 (기존 코드 수정 최소화)
