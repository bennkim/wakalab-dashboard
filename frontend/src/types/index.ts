/**
 * Types barrel — re-exports all domain types for backward compatibility.
 * Usage: import { Job, AnalysisResult, RadarChannel, ... } from '@/types'
 */

export { type JobStatus, type Job, type PhaseLog, type PhaseDone, type ProgressEvent } from './common';
export {
  type ScriptElement, type ScriptAnalysisAppeal, type ScriptAnalysis,
  type EmotionType, type StructureType, type ConnectionType,
  type ScriptUtterance, type AlphaTechnique, type ScriptAlpha,
  type AppealPoint, type TranscriptSegment, type SceneCard,
  type RiskZone, type DropoffAnalysis, type PerformanceMetrics,
  type VideoRecipe, type DiagnosisDimension, type DiagnosisEntry,
  type Diagnosis, type Prescription,
} from './analyze';
export * from './radar';
export * from './library';
export * from './recipe';
export { type ApiError, type ApiResponse, type UploadUrlResponse, type CreateJobResponse, type JobStatusResponse, type DeleteJobResponse, type V2ResultResponse, type QuotaFeature, type QuotaResponse, type InsightCategoryResponse, type InsightCategoryDetailResponse, type GenerateScriptResponse, type CompareJobResponse, type CompareResultResponse, type RadarChannelResponse, type RadarReelResponse, type CreateRadarChannelResponse, type SyncRadarChannelResponse, type LibraryItemResponse, type CreateLibraryItemResponse, type UpdateLibraryItemResponse, type ProfileResponse, type AdminStatsResponse, type AdminJobResponse, type AdminUserResponse, type PhaseLogEvent, type PhaseDoneEvent } from './api';
