/**
 * useCompare — data loading + state management for ComparePage.
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { supabase } from '../lib/supabase';
import { listJobs, getQuota, compareVideos, getCompareJobStatus } from '../lib/api';
import { trigger } from '../lib/tracker/trigger';
import type { Job } from '../types';
import type { CompareResponse, CrossAnalysisJSON } from '../lib/api';

/* ── Types ── */

export interface VideoSlot {
  jobId: string;
  title: string;
  thumbnailUrl?: string;
  status: 'completed' | 'processing' | 'pending' | 'failed';
}

export type AnalysisMode = 'pattern' | 'benchmark';

/* ── Event logging helper ── */

export async function logCompareEvent(action: string, metadata: Record<string, unknown>) {
  try {
    const { data } = await supabase.auth.getSession();
    const userId = data.session?.user?.id;
    if (!userId) return;
    await supabase.from('user_activity_logs').insert({
      user_id: userId,
      action,
      metadata,
    });
  } catch { /* silent */ }
}

/* ── Hook ── */

export function useCompare({ embedded = false }: { embedded?: boolean } = {}) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { compareJobId } = useParams<{ compareJobId?: string }>();
  const { t } = useTranslation();

  // Input state
  const [slots, setSlots] = useState<VideoSlot[]>([]);
  const [mode, setMode] = useState<AnalysisMode>('benchmark');
  const [targetJobId, setTargetJobId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const [libraryJobs, setLibraryJobs] = useState<Job[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);

  // Compare state
  const [comparing, setComparing] = useState(false);
  const [report, setReport] = useState<CompareResponse | null>(null);
  const [crossReport, setCrossReport] = useState<CrossAnalysisJSON | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadingResult, setLoadingResult] = useState(false);
  const [progress, setProgress] = useState<{ step: number; total: number; label: string } | null>(null);

  // History
  const [history, setHistory] = useState<Array<{ id: string; status: string; mode: string | null; created_at: string; result_ids: string[] }>>([]);

  // Quota
  const [quotaInfo, setQuotaInfo] = useState<{ used: number; limit: number } | null>(null);

  // Load quota + history
  useEffect(() => {
    getQuota().then((q) => {
      const c = q.quotas?.compare;
      if (c) setQuotaInfo({ used: c.used ?? 0, limit: (c.base ?? 0) + (c.bonus ?? 0) });
    }).catch((e) => console.warn('[Compare]', e));

    // Load compare history
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!session) return;
      const API_URL = import.meta.env.VITE_API_URL || '';
      fetch(`${API_URL}/api/compare-history`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
        .then((r) => r.ok ? r.json() : [])
        .then(setHistory)
        .catch((e) => console.warn('[Compare]', e));
    });
  }, []);

  // Load result from URL param
  useEffect(() => {
    if (!compareJobId) return;
    setLoadingResult(true);
    getCompareJobStatus(compareJobId)
      .then((status) => {
        if (status.cross_analysis_json) {
          setCrossReport(status.cross_analysis_json);
        } else if (status.result) {
          setReport(status.result);
        }
      })
      .catch(() => setError(t('compare.loadError', '결과를 불러올 수 없습니다')))
      .finally(() => setLoadingResult(false));
  }, [compareJobId, t]);

  // Parse URL params on mount
  useEffect(() => {
    const idsParam = searchParams.get('ids');
    const baseParam = searchParams.get('base');
    if (idsParam) {
      const ids = idsParam.split(',').filter(Boolean).slice(0, 3);
      loadSlotsFromIds(ids);
    } else if (baseParam) {
      loadSlotsFromIds([baseParam]);
      setTargetJobId(baseParam);
      setMode('benchmark');
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const loadSlotsFromIds = async (ids: string[]) => {
    try {
      const jobs = await listJobs();
      const newSlots: VideoSlot[] = [];
      for (const id of ids) {
        const job = jobs.find((j) => j.id === id);
        if (job) {
          newSlots.push({
            jobId: job.id,
            title: job.title || job.video_name || t('compare.video', '영상'),
            thumbnailUrl: job.thumbnail_url,
            status: job.status as VideoSlot['status'],
          });
        }
      }
      setSlots(newSlots);
    } catch { /* silent */ }
  };

  // Load library jobs for modal
  const openAddModal = useCallback(async () => {
    setShowAddModal(true);
    setLoadingJobs(true);
    try {
      const jobs = await listJobs();
      setLibraryJobs(jobs.filter((j) => j.status === 'completed'));
    } catch { /* silent */ }
    setLoadingJobs(false);
  }, []);

  const addSlot = (job: Job) => {
    if (slots.length >= 3) return;
    if (slots.some((s) => s.jobId === job.id)) return;
    const newSlot: VideoSlot = {
      jobId: job.id,
      title: job.title || job.video_name || t('compare.video', '영상'),
      thumbnailUrl: job.thumbnail_url,
      status: job.status as VideoSlot['status'],
    };
    setSlots((prev) => [...prev, newSlot]);
    setShowAddModal(false);
    logCompareEvent('compare_add_video', { source: 'library', result_id: job.id, has_analysis: job.status === 'completed' });
  };

  const removeSlot = (jobId: string) => {
    setSlots((prev) => prev.filter((s) => s.jobId !== jobId));
    if (targetJobId === jobId) setTargetJobId(null);
  };

  const allCompleted = slots.length >= 2 && slots.every((s) => s.status === 'completed');

  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Cleanup polling on unmount
  useEffect(() => {
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, []);

  const handleCompare = async () => {
    if (!allCompleted) return;
    setComparing(true);
    setError(null);
    trigger('Compare_Start_Btn_Click');

    logCompareEvent('compare_mode_select', { mode, target_job_id: targetJobId });

    try {
      const { job_id } = await compareVideos({
        result_ids: slots.map((s) => s.jobId),
        mode,
        target_job_id: mode === 'benchmark' ? targetJobId : null,
        // backward compat
        scenario: mode === 'benchmark' ? 'A' : 'B',
        base_result_id: mode === 'benchmark' ? (targetJobId || undefined) : undefined,
      });

      // Poll for completion
      setProgress(null);
      pollRef.current = setInterval(async () => {
        try {
          const status = await getCompareJobStatus(job_id);
          if (status.progress) {
            setProgress(status.progress);
          }
          if (status.status === 'completed') {
            if (pollRef.current) clearInterval(pollRef.current);
            pollRef.current = null;
            setProgress(null);
            // v2 cross_analysis_json takes priority
            if (status.cross_analysis_json) {
              setCrossReport(status.cross_analysis_json);
            } else if (status.result) {
              setReport(status.result);
            }
            setComparing(false);
            trigger('Compare_Complete', { compare_job_id: job_id });
            if (!embedded) navigate(`/app/compare/${job_id}`, { replace: true });
            logCompareEvent('compare_report_generate', { video_count: slots.length, mode });
          } else if (status.status === 'failed') {
            if (pollRef.current) clearInterval(pollRef.current);
            pollRef.current = null;
            setProgress(null);
            setError(status.error_message || t('compare.failed', '비교 분석에 실패했습니다'));
            setComparing(false);
          }
        } catch {
          // Polling error — keep retrying
        }
      }, 2000);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : t('compare.failed', '비교 분석에 실패했습니다');
      setError(msg);
      setComparing(false);
    }
  };

  return {
    // State
    slots, mode, setMode, targetJobId, setTargetJobId,
    showAddModal, setShowAddModal,
    libraryJobs, loadingJobs,
    comparing, report, setReport, crossReport, setCrossReport,
    error, loadingResult, progress,
    history, quotaInfo,
    allCompleted,
    // Actions
    openAddModal, addSlot, removeSlot, handleCompare,
    loadHistoryResult: async (jobId: string) => {
      setLoadingResult(true);
      setError(null);
      try {
        const status = await getCompareJobStatus(jobId);
        if (status.cross_analysis_json) {
          setCrossReport(status.cross_analysis_json);
        } else if (status.result) {
          setReport(status.result);
        }
      } catch {
        setError(t('compare.loadError', '결과를 불러올 수 없습니다'));
      } finally {
        setLoadingResult(false);
      }
    },
    navigate, t,
  };
}
