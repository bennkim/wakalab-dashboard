/**
 * Analyze domain API — job creation, listing, status, deletion, progress subscription.
 */
import type { Job } from '../../types';
import type { RecipeJSON } from '../../types/recipe';
import { supabase } from '../supabase';
import { API_URL, authHeaders } from './index';

/**
 * Upload file to R2 via presigned URL, then start analysis.
 * onProgress fires with 0-100 during the R2 upload phase.
 */
export async function createJob(
  file: File,
  onProgress?: (percent: number) => void,
  productName?: string,
  productCategory?: string,
  language?: string,
): Promise<{ id: string }> {
  const headers = await authHeaders();

  // 1. Get presigned upload URL from backend
  const urlRes = await fetch(`${API_URL}/api/upload-url`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      filename: file.name,
      content_type: file.type || 'video/mp4',
    }),
  });
  if (!urlRes.ok) {
    const err = await urlRes.json().catch(() => ({ detail: '업로드 URL 발급에 실패했습니다' }));
    throw new Error((typeof err.detail === 'string' ? err.detail : JSON.stringify(err.detail)) || '업로드 URL 발급에 실패했습니다');
  }
  const { upload_url, r2_key } = await urlRes.json();

  // 2. Upload file directly to R2 via presigned URL (with progress)
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', upload_url);
    xhr.setRequestHeader('Content-Type', file.type || 'video/mp4');

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`R2 업로드 실패 (${xhr.status})`));
      }
    };
    xhr.onerror = () => reject(new Error('R2 업로드 중 네트워크 오류'));
    xhr.send(file);
  });

  // 3. Start analysis with R2 key
  const analyzeRes = await fetch(`${API_URL}/api/analyze`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      r2_key,
      filename: file.name,
      file_size_mb: file.size / (1024 * 1024),
      product_name: productName || null,
      product_category: productCategory || null,
      language: language || null,
    }),
  });
  if (!analyzeRes.ok) {
    const err = await analyzeRes.json().catch(() => ({ detail: '분석 시작에 실패했습니다' }));
    throw new Error((typeof err.detail === 'string' ? err.detail : JSON.stringify(err.detail)) || '분석 시작에 실패했습니다');
  }
  const data = await analyzeRes.json();
  return { id: data.job_id };
}

export async function getJob(id: string): Promise<Job> {
  const res = await fetch(`${API_URL}/api/jobs/${id}`, {
    headers: await authHeaders(),
  });
  if (!res.ok) {
    throw new Error('작업을 찾을 수 없습니다');
  }
  return res.json();
}

/**
 * Start analysis from a video URL (server-side download).
 */
export async function createJobFromUrl(
  videoUrl: string,
  productName?: string,
  productCategory?: string,
  meta?: { title?: string; thumbnail_url?: string; channel_name?: string; source_url?: string; posted_at?: string },
  language?: string,
): Promise<{ id: string }> {
  const headers = await authHeaders();
  const res = await fetch(`${API_URL}/api/analyze-url`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      video_url: videoUrl,
      product_name: productName || null,
      product_category: productCategory || null,
      language: language || null,
      ...(meta || {}),
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: 'URL 분석 시작에 실패했습니다' }));
    const detail = typeof err.detail === 'string' ? err.detail : JSON.stringify(err.detail);
    throw new Error(detail || 'URL 분석 시작에 실패했습니다');
  }
  const data = await res.json();
  return { id: data.job_id };
}

export interface V2Result {
  recipe: RecipeJSON;
  video_url: string | null;
  thumbnails: Record<string, string>;
}

export async function getResult(id: string): Promise<V2Result> {
  const res = await fetch(`${API_URL}/api/results/${id}`, {
    headers: await authHeaders(),
  });
  if (!res.ok) {
    throw new Error('결과를 찾을 수 없습니다');
  }
  const data = await res.json();
  return {
    recipe: data.recipe_json,
    video_url: data.video_url || null,
    thumbnails: data.thumbnails || {},
  };
}

export async function listJobs(): Promise<Job[]> {
  const res = await fetch(`${API_URL}/api/jobs`, {
    headers: await authHeaders(),
  });
  if (!res.ok) {
    throw new Error('작업 목록을 불러올 수 없습니다');
  }
  return res.json();
}

export async function getJobStatus(jobId: string): Promise<{ status: string; id: string }> {
  const res = await fetch(`${API_URL}/api/jobs/${jobId}`, {
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error('Failed to get job status');
  return res.json();
}

export async function deleteJob(jobId: string): Promise<void> {
  // Soft delete via backend API (bypasses RLS)
  const res = await fetch(`${API_URL}/api/jobs/${jobId}`, {
    method: 'DELETE',
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error('삭제에 실패했습니다');
}

/**
 * Subscribe to job progress via SSE.
 * Returns an EventSource that emits phase updates.
 * Caller must close() when done.
 */
export async function subscribeJobProgress(
  jobId: string,
  onEvent: (event: import('../../types').ProgressEvent) => void,
): Promise<EventSource> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token || '';
  // EventSource doesn't support custom headers, so pass token as query param
  const es = new EventSource(`${API_URL}/api/jobs/${jobId}/progress?token=${token}`);
  es.onmessage = (e) => {
    try {
      const parsed = JSON.parse(e.data);
      onEvent(parsed);
    } catch { /* ignore parse errors */ }
  };
  return es;
}

export async function generateScript(resultId: string): Promise<{ job_id: string }> {
  const res = await fetch(`${API_URL}/api/generate-script`, {
    method: 'POST',
    headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify({ result_id: resultId }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: '대본 생성에 실패했습니다' }));
    throw new Error((typeof err.detail === 'string' ? err.detail : JSON.stringify(err.detail)) || '대본 생성에 실패했습니다');
  }
  return res.json();
}

// ─── Insights API ───

export async function getInsightCategories(): Promise<{ category: string; count: number }[]> {
  const res = await fetch(`${API_URL}/api/insights/categories`);
  if (!res.ok) throw new Error('카테고리 목록을 불러올 수 없습니다');
  return res.json();
}

export async function getInsightCategory(categoryName: string): Promise<Record<string, unknown>> {
  const res = await fetch(`${API_URL}/api/insights/category/${encodeURIComponent(categoryName)}`);
  if (!res.ok) throw new Error('카테고리 인사이트를 불러올 수 없습니다');
  return res.json();
}

// ─── Quota API ───

export interface QuotaFeature {
  base: number;
  bonus: number;
  used: number;
}

export interface QuotaResponse {
  plan: string;
  quotas: Record<string, QuotaFeature>;
  reset_at?: string;
}

export async function getQuota(): Promise<QuotaResponse> {
  const res = await fetch(`${API_URL}/api/quota`, {
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error('quota 정보를 불러올 수 없습니다');
  return res.json();
}

export async function logProInterest(feature: string, plan: string): Promise<void> {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user?.id;
  if (!userId) return;
  await supabase.from('user_activity_logs').insert({
    user_id: userId,
    action: 'pro_interest',
    metadata: { feature, plan },
  });
}

export async function requestSurveyBonus(satisfaction: string, desiredFeatures: string, priceRange: string): Promise<QuotaResponse> {
  const res = await fetch(`${API_URL}/api/quota/survey-bonus`, {
    method: 'POST',
    headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify({ satisfaction, desired_features: desiredFeatures, price_range: priceRange }),
  });
  if (!res.ok) throw new Error('보너스 요청에 실패했습니다');
  return res.json();
}

export interface ProTrialRequest {
  satisfaction: string;
  useful_features: string[];
  desired_features: string;
  price_range: string;
  recommendation: string;
}

export async function requestProTrial(body: ProTrialRequest): Promise<QuotaResponse & { trial_expires_at?: string }> {
  const res = await fetch(`${API_URL}/api/quota/pro-trial`, {
    method: 'POST',
    headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error('Pro 체험 요청에 실패했습니다');
  return res.json();
}
