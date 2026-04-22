/**
 * API Response types — common API response patterns for WakaLab
 */

// ─── Common API Response Types ──────────────────────────────────────────

export interface ApiError {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
}

export interface ApiResponse<T> {
  data: T;
}

// ─── Analysis API Response Types ─────────────────────────────────────────

export interface UploadUrlResponse {
  upload_url: string;
  r2_key: string;
}

export interface CreateJobResponse {
  job_id: string;
}

export interface JobStatusResponse {
  status: string;
  id: string;
}

export interface DeleteJobResponse {
  success: boolean;
}

// ─── Result API Response Types ───────────────────────────────────────────

export interface V2ResultResponse {
  recipe_json: import('./recipe').RecipeJSON;
  video_url: string | null;
  thumbnails: Record<string, string>;
}

// ─── Quota API Response Types ────────────────────────────────────────────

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

// ─── Insights API Response Types ─────────────────────────────────────────

export interface InsightCategoryResponse {
  category: string;
  count: number;
}

export interface InsightCategoryDetailResponse extends Record<string, unknown> {
  // Flexible structure for category insight data
}

// ─── Script Generation Response Types ────────────────────────────────────

export interface GenerateScriptResponse {
  job_id: string;
}

// ─── Compare API Response Types ──────────────────────────────────────────

export interface CompareJobResponse {
  job_id: string;
}

export interface CompareResultResponse {
  result: Record<string, unknown>;
}

// ─── Radar API Response Types ────────────────────────────────────────────

export interface RadarChannelResponse {
  channels: import('./radar').RadarChannel[];
  total: number;
}

export interface RadarReelResponse {
  reels: import('./radar').RadarReel[];
  total: number;
  has_more: boolean;
}

export interface CreateRadarChannelResponse {
  id: string;
  ig_username: string;
}

export interface SyncRadarChannelResponse {
  message: string;
  reels_found: number;
}

// ─── Library API Response Types ──────────────────────────────────────────

export interface LibraryItemResponse {
  items: import('./library').LibraryItem[];
  total: number;
  has_more: boolean;
}

export interface CreateLibraryItemResponse {
  id: string;
}

export interface UpdateLibraryItemResponse {
  id: string;
  updated_fields: string[];
}

// ─── Auth API Response Types ─────────────────────────────────────────────

export interface ProfileResponse {
  user: {
    id: string;
    email: string;
    created_at: string;
    plan?: string;
  };
}

// ─── Admin API Response Types ────────────────────────────────────────────

export interface AdminStatsResponse {
  total_users: number;
  total_jobs: number;
  jobs_today: number;
  jobs_this_week: number;
  jobs_this_month: number;
  avg_processing_time_sec: number;
  success_rate: number;
  storage_usage_gb: number;
  token_usage_today: number;
  token_cost_today_usd: number;
}

export interface AdminJobResponse {
  jobs: Array<{
    id: string;
    user_email: string;
    status: string;
    video_name: string;
    duration_sec: number | null;
    created_at: string;
    completed_at: string | null;
    error_message: string | null;
  }>;
  total: number;
}

export interface AdminUserResponse {
  users: Array<{
    id: string;
    email: string;
    created_at: string;
    plan: string | null;
    job_count: number;
    last_job_at: string | null;
  }>;
  total: number;
}

// ─── SSE Progress Event Types ────────────────────────────────────────────

export interface PhaseLogEvent {
  type: 'phase';
  id: string;
  phase_name: string;
  status: 'running' | 'success' | 'fail';
  duration_ms: number | null;
  error_message: string | null;
  created_at: string;
  finished_at: string | null;
}

export interface PhaseDoneEvent {
  type: 'done';
  status: 'completed' | 'failed';
}

export type ProgressEvent = PhaseLogEvent | PhaseDoneEvent;