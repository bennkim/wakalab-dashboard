/**
 * Admin utilities — hardcoded admin whitelist + Supabase helpers for admin queries.
 */
import { supabase } from './supabase';

// Admin user IDs whitelist (환경변수 또는 하드코딩)
const ADMIN_IDS: string[] = (() => {
  const envIds = import.meta.env.VITE_ADMIN_IDS;
  if (envIds) return envIds.split(',').map((id: string) => id.trim());
  return [];
})();

export function isAdmin(userId: string | undefined): boolean {
  if (!userId) return false;
  return ADMIN_IDS.includes(userId);
}

// ─── Dashboard RPC helpers ───

interface DateRange {
  start: string; // ISO date string
  end: string;
}

function getDateRange(period: string): DateRange {
  const now = new Date();
  const end = now.toISOString();
  let start: Date;

  switch (period) {
    case 'today':
      start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      break;
    case '7d':
      start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      break;
    case '30d':
      start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      break;
    case 'all':
    default:
      start = new Date(2020, 0, 1);
      break;
  }

  return { start: start.toISOString(), end };
}

// ─── Dashboard Metrics ───

export async function fetchDashboardMetrics(period: string) {
  const { start } = getDateRange(period);

  // Parallel queries
  const [signupsRes, jobsRes, dauRes] = await Promise.all([
    // 신규 가입자 — auth.users는 클라이언트에서 직접 접근 불가, RPC 사용
    supabase.rpc('admin_count_signups', { start_date: start }),
    // 분석 완료
    supabase
      .from('jobs')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'completed')
      .gte('completed_at', start),
    // 활성 사용자 (DAU)
    supabase.rpc('admin_count_active_users', { start_date: start }),
  ]);

  // 누적 수
  const [totalSignupsRes, totalJobsRes] = await Promise.all([
    supabase.rpc('admin_count_signups', { start_date: '2020-01-01T00:00:00Z' }),
    supabase
      .from('jobs')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'completed'),
  ]);

  return {
    signups: signupsRes.data ?? 0,
    totalSignups: totalSignupsRes.data ?? 0,
    completedJobs: jobsRes.count ?? 0,
    totalCompletedJobs: totalJobsRes.count ?? 0,
    activeUsers: dauRes.data ?? 0,
  };
}

// ─── Dashboard Charts ───

export async function fetchDailySignupsAndJobs(period: string) {
  const { start } = getDateRange(period);

  const [signupsRes, jobsRes] = await Promise.all([
    supabase.rpc('admin_daily_signups', { start_date: start }),
    supabase.rpc('admin_daily_completed_jobs', { start_date: start }),
  ]);

  return {
    dailySignups: signupsRes.data ?? [],
    dailyJobs: jobsRes.data ?? [],
  };
}

export async function fetchDailyActiveUsers(period: string) {
  const { start } = getDateRange(period);
  const res = await supabase.rpc('admin_daily_active_users', { start_date: start });
  return res.data ?? [];
}

// ─── Pipeline ───

export async function fetchPipelineCosts(_period: string) {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
  const weekStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString();

  const [todayRes, weekRes, monthRes, avgRes] = await Promise.all([
    supabase.rpc('admin_pipeline_cost_sum', { start_date: todayStart }),
    supabase.rpc('admin_pipeline_cost_sum', { start_date: weekStart }),
    supabase.rpc('admin_pipeline_cost_sum', { start_date: monthStart }),
    supabase.rpc('admin_pipeline_cost_avg'),
  ]);

  return {
    today: todayRes.data ?? 0,
    week: weekRes.data ?? 0,
    month: monthRes.data ?? 0,
    perJob: avgRes.data ?? 0,
  };
}

export async function fetchPhaseSuccessRates(period: string) {
  const { start } = getDateRange(period);
  const res = await supabase.rpc('admin_phase_success_rates', { start_date: start });
  return res.data ?? [];
}

export async function fetchRecentFailures() {
  const res = await supabase
    .from('pipeline_logs')
    .select('started_at, phase_name, status, error_message, model_used, result_id')
    .in('status', ['fail', 'retry'])
    .order('started_at', { ascending: false })
    .limit(20);
  return res.data ?? [];
}

export async function fetchAvgAnalysisTime(period: string) {
  const { start } = getDateRange(period);
  const res = await supabase.rpc('admin_avg_analysis_time', { start_date: start });
  return res.data ?? [];
}

// ─── Users ───

export async function fetchUsers(params: {
  search?: string;
  plan?: string;
  proInterest?: boolean;
  offset?: number;
  limit?: number;
}) {
  const res = await supabase.rpc('admin_list_users', {
    search_email: params.search || '',
    filter_plan: params.plan || '',
    filter_pro_interest: params.proInterest ?? false,
    page_offset: params.offset ?? 0,
    page_limit: params.limit ?? 50,
  });
  return res.data ?? [];
}

export async function fetchUserDetail(userId: string) {
  const [quotaRes, logsRes, resultsRes] = await Promise.all([
    supabase
      .from('user_quotas')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('user_activity_logs')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(30),
    supabase.rpc('admin_user_results', { target_user_id: userId }),
  ]);

  return {
    quota: quotaRes.data,
    logs: logsRes.data ?? [],
    results: resultsRes.data ?? [],
  };
}

export async function updateUserQuota(
  userId: string,
  quotas: Record<string, { limit: number; used: number }>,
) {
  const res = await supabase
    .from('user_quotas')
    .update({
      quotas,
      updated_at: new Date().toISOString(),
    })
    .eq('user_id', userId);
  return res;
}

const PLAN_DEFAULTS: Record<string, Record<string, { limit: number; used: number }>> = {
  free: {
    analyze: { limit: 20, used: 0 }, compare: { limit: 2, used: 0 }, library: { limit: 20, used: 0 },
    radar: { limit: 1, used: 0 }, guide: { limit: 3, used: 0 }, script: { limit: 1, used: 0 }, search: { limit: 10, used: 0 },
  },
  pro: {
    analyze: { limit: 50, used: 0 }, compare: { limit: 20, used: 0 }, library: { limit: 200, used: 0 },
    radar: { limit: 5, used: 0 }, guide: { limit: 30, used: 0 }, script: { limit: 10, used: 0 }, search: { limit: 100, used: 0 },
  },
  max: {
    analyze: { limit: 150, used: 0 }, compare: { limit: 60, used: 0 }, library: { limit: 500, used: 0 },
    radar: { limit: 15, used: 0 }, guide: { limit: 100, used: 0 }, script: { limit: 30, used: 0 }, search: { limit: 300, used: 0 },
  },
  ultra: {
    analyze: { limit: 500, used: 0 }, compare: { limit: 200, used: 0 }, library: { limit: 2000, used: 0 },
    radar: { limit: 50, used: 0 }, guide: { limit: 300, used: 0 }, script: { limit: 100, used: 0 }, search: { limit: 1000, used: 0 },
  },
  enterprise: {
    analyze: { limit: 2000, used: 0 }, compare: { limit: 500, used: 0 }, library: { limit: 10000, used: 0 },
    radar: { limit: 200, used: 0 }, guide: { limit: 1000, used: 0 }, script: { limit: 500, used: 0 }, search: { limit: 5000, used: 0 },
  },
  god: {
    analyze: { limit: 999999, used: 0 }, compare: { limit: 999999, used: 0 }, library: { limit: 999999, used: 0 },
    radar: { limit: 999999, used: 0 }, guide: { limit: 999999, used: 0 }, script: { limit: 999999, used: 0 }, search: { limit: 999999, used: 0 },
  },
};

export function getPlanDefaults(plan: string) {
  return PLAN_DEFAULTS[plan] ?? PLAN_DEFAULTS.free;
}

export async function updateUserPlan(userId: string, plan: string) {
  // 백엔드 API를 통해 plan 변경 (base/bonus/used 형식 보장)
  const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token || '';

  const res = await fetch(`${API_URL}/api/admin/user/${userId}/plan`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify({ plan }),
  });

  if (!res.ok) {
    const detail = await res.json().catch(() => ({ detail: 'Plan change failed' }));
    throw new Error(typeof detail.detail === 'string' ? detail.detail : JSON.stringify(detail.detail));
  }

  const data = await res.json();
  return { res: data, newQuotas: data.quotas };
}

// ─── Content Library ───

export async function fetchContentLibrary(params: {
  category?: string;
  platform?: string;
  userSearch?: string;
  offset?: number;
  limit?: number;
}) {
  const API_URL = import.meta.env.VITE_API_URL || '';
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token || '';

  const qs = new URLSearchParams({
    category: params.category || '',
    platform: params.platform || '',
    user_search: params.userSearch || '',
    offset: String(params.offset ?? 0),
    limit: String(params.limit ?? 50),
  });

  const res = await fetch(`${API_URL}/api/admin/content?${qs}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Failed to fetch content library');
  return res.json();
}

export async function fetchContentDetail(resultId: string) {
  const API_URL = import.meta.env.VITE_API_URL || '';
  const { data: { session } } = await supabase.auth.getSession();
  const token = session?.access_token || '';

  const res = await fetch(`${API_URL}/api/admin/content/${resultId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Failed to fetch content detail');
  return res.json();
}

export async function fetchContentFilters() {
  const [catRes, platRes] = await Promise.all([
    supabase.rpc('admin_content_categories'),
    supabase.rpc('admin_content_platforms'),
  ]);
  return {
    categories: (catRes.data ?? []) as string[],
    platforms: (platRes.data ?? []) as string[],
  };
}
