import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { API_URL, authHeaders } from '../lib/api';

interface UserPlan {
  plan: string;
  permissions: string[];
  quotas: Record<string, { base: number; bonus: number; used: number }>;
}

export function usePermission() {
  const { session } = useAuth();
  const [planInfo, setPlanInfo] = useState<UserPlan | null>(null);

  useEffect(() => {
    if (!session) { setPlanInfo(null); return; }
    (async () => {
      try {
        const res = await fetch(`${API_URL}/api/me`, {
          headers: await authHeaders(),
        });
        if (res.ok) setPlanInfo(await res.json());
      } catch { /* ignore */ }
    })();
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
