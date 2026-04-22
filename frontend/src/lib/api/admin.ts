/**
 * Admin domain API — admin user management, plan updates.
 */
import { API_URL, authHeaders } from './index';

export async function adminUpdatePlan(userId: string, plan: string): Promise<{ ok: boolean }> {
  const res = await fetch(`${API_URL}/api/admin/user/${userId}/plan`, {
    method: 'PUT',
    headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify({ plan }),
  });
  if (!res.ok) throw new Error('등급 변경 실패');
  return res.json();
}
