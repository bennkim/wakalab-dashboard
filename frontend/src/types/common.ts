// ─── Common types (Job, Progress, etc.) ───

export type JobStatus = 'pending' | 'processing' | 'completed' | 'failed';

export interface Job {
  id: string;
  user_id?: string;
  status: JobStatus;
  video_url?: string;
  video_name: string;
  video_size_mb: number;
  duration_sec?: number;
  created_at: string;
  started_at?: string;
  completed_at?: string;
  error_message?: string;
  product_name?: string;
  product_category?: string;
  source_url?: string;
  original_filename?: string;
  thumbnail_url?: string;
  title?: string;
  channel_name?: string;
  posted_at?: string;
}

export interface PhaseLog {
  type: 'phase';
  id: string;
  phase_name: string;
  status: 'running' | 'success' | 'fail';
  duration_ms: number | null;
  error_message: string | null;
  created_at: string;
  finished_at: string | null;
}

export interface PhaseDone {
  type: 'done';
  status: 'completed' | 'failed';
}

export type ProgressEvent = PhaseLog | PhaseDone;
