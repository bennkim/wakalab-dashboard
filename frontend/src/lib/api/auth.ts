/**
 * Auth domain API — user profile, onboarding, language preferences.
 */
import { API_URL, authHeaders } from './index';

// ─── Onboarding API ───

export interface OnboardingData {
  job_role: string | null;
  company_type: string | null;
  categories: string[];
  acquisition_channel: string | null;
}

export interface ExtraInfoData {
  company_name: string | null;
  monthly_video_count: string | null;
  team_size: string | null;
  interested_features: string[];
}

export interface BonusResponse {
  ok: boolean;
  bonus: Record<string, number>;
}

export interface UserProfile {
  user_id: string;
  onboarding_completed: boolean;
  extra_info_completed: boolean;
  [key: string]: unknown;
}

export async function getUserProfile(): Promise<UserProfile> {
  const res = await fetch(`${API_URL}/api/user/profile`, {
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error('프로필 조회 실패');
  return res.json();
}

export async function completeOnboarding(data: OnboardingData): Promise<BonusResponse> {
  const res = await fetch(`${API_URL}/api/onboarding-complete`, {
    method: 'POST',
    headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('온보딩 저장 실패');
  return res.json();
}

export async function updatePreferredLanguage(lang: string): Promise<void> {
  const res = await fetch(`${API_URL}/api/user/profile/language`, {
    method: 'PATCH',
    headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify({ preferred_language: lang }),
  });
  if (!res.ok) throw new Error('언어 설정 저장 실패');
}

export async function completeExtraInfo(data: ExtraInfoData): Promise<BonusResponse> {
  const res = await fetch(`${API_URL}/api/extra-info-complete`, {
    method: 'POST',
    headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error('추가정보 저장 실패');
  return res.json();
}
