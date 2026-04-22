/**
 * Compare domain API — video comparison, cross-analysis, guide jobs.
 */
import { API_URL, authHeaders } from './index';

// ─── Compare API ───

export interface CompareRequest {
  result_ids: string[];
  scenario?: 'A' | 'B';
  base_result_id?: string;
  // v2 fields
  mode?: 'pattern' | 'benchmark';
  target_job_id?: string | null;
}

// ─── CrossAnalysisJSON (v2) ───

export interface VideoSummary {
  job_id: string;
  video_name: string;
  thumbnail_url: string | null;
  identity: {
    name: string;
    brand: string | null;
    category_ko: string;
    platform: string;
  };
  meta: { duration: number };
  is_target: boolean;
}

export interface CrossSummary {
  headline: string;
  description: string;
}

export type InsightCategory = 'hook' | 'structure' | 'appeal' | 'style' | 'rhythm' | 'engagement';

export interface InsightItem {
  title: string;
  finding: string;
  implication: string;
  evidence: string;
  category: InsightCategory;
  related_videos: string[];
}

export interface CrossInsights {
  commonalities: InsightItem[];
  differences: InsightItem[];
}

export interface VideoValue {
  video_id: string;
  value: string | number | null;
  raw_value: number | null;
}

export interface ComparisonItem {
  label: string;
  key: string;
  values: VideoValue[];
  winner_video_id: string | null;
  winner_reason: string | null;
}

export interface StructureComparison {
  items: ComparisonItem[];
}

export type AppealType = 'composition' | 'function' | 'experience' | 'trust' | 'value' | 'comparison' | 'emotion';

export interface AppealVideoData {
  video_id: string;
  percentage: number;
  count: number;
  representative_claim: string | null;
  strategy: string | null;
}

export interface AppealTypeComparison {
  type: AppealType;
  type_label: string;
  videos: AppealVideoData[];
}

export interface AppealComparison {
  by_type: AppealTypeComparison[];
  strategy_summary: string | null;
}

export interface CrossAnalysisJSON {
  schema_version: string;
  mode: 'pattern' | 'benchmark';
  target_video_id: string | null;
  videos: VideoSummary[];
  summary: CrossSummary;
  insights: CrossInsights;
  structure_comparison: StructureComparison;
  appeal_comparison: AppealComparison;
  pipeline: {
    analyzed_at: string;
    model_version: string;
    token_usage: {
      total_input: number;
      total_output: number;
      estimated_cost_usd: number;
    };
  };
}

export interface StructureRow {
  key: string;
  label: string;
  values: (string | number | boolean | null | Record<string, number> | string[])[];
}

export interface ClaimMatch {
  video: string;
  result_id: string;
  claim: string;
  type: string;
  time_range?: [number, number];
  strategy?: string;
}

export interface MatchedGroup {
  theme: string;
  claims: ClaimMatch[];
}

export interface ClaimMatching {
  matched_groups: MatchedGroup[];
  unique_claims: ClaimMatch[];
}

export interface CoachingItem {
  topic: string;
  current: string;
  suggestion: string;
  evidence: string;
}

export interface Coaching {
  title: string;
  items: CoachingItem[];
  pattern_summary?: string;
}

export interface CompareResponse {
  report_id: string;
  scenario: string;
  base_result_id: string | null;
  result_ids: string[];
  video_labels: string[];
  structure: StructureRow[];
  claim_matching: ClaimMatching;
  coaching: Coaching;
}

export async function compareVideos(body: CompareRequest): Promise<{ job_id: string }> {
  const res = await fetch(`${API_URL}/api/compare`, {
    method: 'POST',
    headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: '비교 분석에 실패했습니다' }));
    throw new Error((typeof err.detail === 'string' ? err.detail : JSON.stringify(err.detail)) || '비교 분석에 실패했습니다');
  }
  return res.json();
}

export interface CompareJobStatus {
  status: string;
  result: CompareResponse | null;
  cross_analysis_json: CrossAnalysisJSON | null;
  error_message: string | null;
  progress?: { step: number; total: number; label: string } | null;
}

export async function getCompareJobStatus(jobId: string): Promise<CompareJobStatus> {
  const res = await fetch(`${API_URL}/api/compare-jobs/${jobId}`, {
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error('상태 조회 실패');
  return res.json();
}

export interface GuideJobStatus {
  status: string;
  result: { script: string } | null;
  error_message: string | null;
}

export async function getGuideJobStatus(jobId: string): Promise<GuideJobStatus> {
  const res = await fetch(`${API_URL}/api/guide-jobs/${jobId}`, {
    headers: await authHeaders(),
  });
  if (!res.ok) throw new Error('상태 조회 실패');
  return res.json();
}
