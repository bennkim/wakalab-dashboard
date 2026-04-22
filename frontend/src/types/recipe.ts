/**
 * Recipe types — 1:1 TypeScript interfaces from core/schemas/recipe.py
 * Generated from RecipeJSON model (schema version 3.0)
 */

// ─── Enums ───────────────────────────────────────────────────────────────

export type Category = 
  | 'food' 
  | 'beauty' 
  | 'fashion' 
  | 'electronics' 
  | 'home' 
  | 'health' 
  | 'kids' 
  | 'pet' 
  | 'fnb' 
  | 'travel' 
  | 'education' 
  | 'finance' 
  | 'other';

export type Platform = 'tiktok' | 'reels' | 'shorts' | 'ad' | 'upload';

export type VisualForm = 'product_shot' | 'in_use' | 'evidence' | 'explanation' | 'mood';

export type ShotType = 'closeup' | 'medium' | 'wide' | 'overhead' | 'pov' | 'unknown';

export type ColorTone = 'warm' | 'cool' | 'neutral' | 'high_contrast' | 'pastel';

export type TextUsage = 'heavy' | 'moderate' | 'minimal' | 'none';

export type CutRhythm = 'regular' | 'irregular' | 'accelerating' | 'decelerating';

export type AttentionArc = 
  | 'building→peak→fade' 
  | 'sustained_high' 
  | 'sustained_low' 
  | 'flat' 
  | 'building' 
  | 'fading';

export type TempoLevel = 'high' | 'medium' | 'low';

export type HumanPresenceType = 'presenter' | 'model' | 'narrator' | 'none';

export type FaceExposure = 'full' | 'partial' | 'none';

export type VoiceType = 'narration' | 'dialogue' | 'voiceover' | 'tts' | 'none';

export type EnergyProfile = 'steady' | 'building' | 'drop' | 'calm_to_hype';

// ─── Summary ─────────────────────────────────────────────────────────────

export interface RecipeSummary {
  strategy: string;
}

// ─── HookFacts (P12 → RecipeJSON.hook_analysis) ────────────────────────

export interface HookFacts {
  has_narration: boolean;
  script_hook_type: string | null;
  visual_hook_type: string | null;
  hook_end_sec: number | null;
  hook_summary: string;
  hook_promise: string;
  weakness: string | null;
  // 대본 팩트
  first_sentence_length: number | null;
  first_block_end_sec: number | null;
  first_block_text: string | null;
  alpha_emotion: string | null;
  alpha_structure: string | null;
  alpha_connection: string | null;
  // 영상 팩트
  has_text_at_0s: boolean;
  has_person_at_0s: boolean;
  has_product_at_0s: boolean;
  shot_type_at_0s: string | null;
  text_content_at_0s: string | null;
  text_position_at_0s: string | null;
  blank_start: boolean;
  // 에너지 팩트
  first_frame_edge_diff: number;
  first_3s_visual_energy_avg: number;
  overall_visual_energy_avg: number;
  first_3s_vs_overall_ratio: number;
  scene_cuts_in_first_3s: number;
  // 일관성
  hook_to_body_consistency: boolean | null;
}

// ─── RiskZone (P12 → RecipeJSON.risk_zones) ─────────────────────────────

export interface RiskZone {
  time_range: [number, number];
  risk_level: 'high' | 'medium' | 'low';
  reason: string;
}

// ─── Product Claims ──────────────────────────────────────────────────────

export interface ProductClaim {
  type: string;
  text: string;
  confidence: number;
  // Pipeline V3 확장 (optional)
  sub_type?: string;
  claim?: string;
  evidence?: string;
  objectivity?: string;
  strategy?: string;
  level?: string;
  appeal_direction?: string;
  // Backward compat (optional)
  time_range?: [number, number];
  layer?: string;
  source?: string;
  verifiable?: boolean;
}

export interface ClaimGroup {
  type: string;
  claims: ProductClaim[];
  weight: number;
  // Pipeline V3 확장 (optional)
  group_id?: string;
  theme?: string;
  core_message?: string;
  mention_count?: number;
  claim_indices?: number[];
}

// ─── Recipe Block Analysis ───────────────────────────────────────────────

export interface RecipeBlockAnalysis {
  block_index: number;
  time_range: [number, number];
  visual_emphasis: string;
  script_visual_relation: string;
  claims: ProductClaim[];
}

// ─── Product (제품 축) ───────────────────────────────────────────────────

export interface RecipeProduct {
  category: Category;
  category_ko: string;
  sub_category: string;
  sub_category_ko: string;
  name: string | null;
  brand: string | null;
  multi_product: boolean;
  is_marketing_video: boolean;
  block_analyses: RecipeBlockAnalysis[];
  claim_groups: ClaimGroup[];
  purchase_reasons: string[];
  core_selling_point: string;
  claims?: ProductClaim[];
}

// ─── Script (대본 축) ────────────────────────────────────────────────────

export interface RecipeBlock {
  text: string;
  time_range: [number, number];
  summary: string;
  persuasion_role: string;
  technique: string;
  segment_indices: number[];
  matched_scenes: number[];
  dropoff_risk: string | null;
  block_type: string;
  alpha_emotion: string | null;
  alpha_structure: string | null;
  alpha_connection: string | null;
  word_indices: number[];
  position_slot: string | null;
  hook_zone: boolean;
}

export interface RecipeScript {
  blocks: RecipeBlock[];
  flow_order: string[];
  alpha_summary: Record<string, number>;
}

// ─── Visual (영상 축) ────────────────────────────────────────────────────

export interface RecipeVisualForm {
  form: VisualForm;
  method: string;
  target: string;
}

export interface RecipeProduction {
  dominant_shot_type: ShotType;
  text_usage: TextUsage;
}

export interface RecipeScene {
  scene_id: number;
  time_range: [number, number];
  duration: number;
  style: string | null;
  style_sub: string | null;
  role: string | null;
  visual_forms: RecipeVisualForm[];
  production: RecipeProduction;
  description: string | null;
  matched_blocks: string[];
  dropoff_risk: string | null;
}

export interface RecipeAttentionPoint {
  t: number;
  score: number;
}

export interface RecipeAttentionCurve {
  points: RecipeAttentionPoint[];
  peak_timestamps: number[];
  avg: number;
}

export interface RecipeRhythm {
  cut_rhythm: CutRhythm;
  attention_arc: AttentionArc;
  tempo_level: TempoLevel;
  total_cuts: number;
  avg_cut_duration: number;
  attention_curve: RecipeAttentionCurve;
}

export interface RecipeVisual {
  scenes: RecipeScene[];
  style_distribution: Record<string, number>;
  style_primary: string | null;
  style_secondary: string | null;
  rhythm: RecipeRhythm | null;
}

// ─── Meta ────────────────────────────────────────────────────────────────

export interface MetaHumanPresence {
  has_face: boolean;
  type: HumanPresenceType;
  face_exposure: FaceExposure;
  face_exposure_pct: number;
}

export interface MetaMusic {
  present: boolean;
  genre: string | null;
  energy_profile: EnergyProfile | null;
}

export interface MetaVoice {
  type: VoiceType;
  tone: string | null;
}

export interface MetaSfx {
  used: boolean;
  types: string[];
}

export interface MetaAudio {
  music: MetaMusic;
  voice: MetaVoice;
  sfx: MetaSfx;
  // Backward compat (optional)
  voice_type?: string;
  music_present?: boolean;
}

export interface RecipeMeta {
  platform: Platform;
  duration: number;
  aspect_ratio: string;
  target_audience: string;
  product_exposure_pct: number;
  product_first_appear: number;
  human_presence: MetaHumanPresence;
  audio: MetaAudio;
  output_language: string;
  video_language: string | null;
}

// ─── Evaluation ──────────────────────────────────────────────────────────

export interface BlockEvaluation {
  block_index: number;
  evaluations: Array<{
    point: string;
    assessment: string;
    suggestion: string;
  }>;
}

export interface EvalImprovement {
  fact: string;
  comment: string;
  suggestion: string;
  priority?: string;
}

export interface EvaluationOutput {
  summary: string;
  strengths: Array<{
    fact: string;
    comment: string;
  }>;
  improvements: EvalImprovement[];
  positioning: Record<string, unknown>;
  block_evaluations: BlockEvaluation[];
  core_persuasion: string;
}

// ─── SegmentEval (structure.hook / body / cta) ──────────────────────────

export interface SegmentEval {
  time_range?: [number, number];
  strengths?: Array<{ fact?: string; comment: string }>;
  improvements?: EvalImprovement[];
  block_types?: string[];
}

// ─── Token Usage ─────────────────────────────────────────────────────────

export interface StageUsage {
  input_tokens: number;
  output_tokens: number;
  model: string;
}

export interface TokenUsage {
  stages: Record<string, StageUsage>;
  total_input: number;
  total_output: number;
  estimated_cost_usd: number;
}

// ─── Pipeline Info ───────────────────────────────────────────────────────

export interface PipelineInfo {
  schema_version: string;
  analyzed_at: string | null;
  model_versions: Record<string, string>;
  token_usage: TokenUsage | null;
}

// ─── Identity (P2 SCAN에서 추출) ─────────────────────────────────────────

export interface RecipeIdentity {
  category: Category;
  category_ko: string;
  sub_category: string;
  sub_category_ko: string;
  name: string | null;
  brand: string | null;
  is_marketing_video: boolean;
  platform: Platform;
  target_audience: string;
}

// ─── Style (P11 MERGE에서 추출) ──────────────────────────────────────────

export interface RecipeStyleInfo {
  primary: string | null;
  secondary: string | null;
  distribution: Record<string, number>;
}

// ─── Legacy type aliases (기존 컴포넌트 호환) ───────────────────────────

export type ScriptBlock = RecipeBlock;
export type VisualScene = RecipeScene;
export type AttentionPoint = RecipeAttentionPoint;
export type ChecklistItem = { item: string; passed: boolean; evidence?: string; detail?: string; label?: string };

// ─── RecipeJSON (최종) ───────────────────────────────────────────────────

export interface RecipeJSON {
  schema_version: string;
  summary: RecipeSummary;
  identity: RecipeIdentity;
  style: RecipeStyleInfo;
  scenes: RecipeScene[];
  product: RecipeProduct;
  script: RecipeScript;
  visual: RecipeVisual;
  engagement: Record<string, unknown> | null;
  meta: RecipeMeta;
  risk_zones: RiskZone[];
  hook_analysis: HookFacts | null;
  evaluation: EvaluationOutput | null;
  audience: AudienceOutput | null;
  pipeline: PipelineInfo;
}

export interface AudienceOutput {
  primary_target: string;
  age_range: number[];
  gender: string;
  interests: string[];
  pain_points: string[];
  purchase_triggers: string[];
  effective_keywords: string[];
  bounce_factors: string[];
  content_summary: string;
  evidence: string[];
}