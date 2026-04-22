/**
 * useAnalyze — state management + upload logic for AnalyzePage.
 */
import { useState, useCallback, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useDropzone, type FileRejection } from 'react-dropzone';
import { useTranslation } from 'react-i18next';
import { createJob, createJobFromUrl, listJobs, getJobStatus, deleteJob, getQuota } from '../lib/api';
import type { QuotaResponse } from '../lib/api';
import { compressTo480p } from '../lib/videoCompress';
import { showToast } from './useToast';
import { trigger } from '../lib/tracker/trigger';
import type { Job } from '../types';

const MAX_SIZE = 200 * 1024 * 1024;
const ACCEPTED_TYPES = { 'video/mp4': ['.mp4'], 'video/quicktime': ['.mov'], 'video/webm': ['.webm'] };
const TIMEOUT_MS = 20 * 60 * 1000; // 20 minutes

export type Phase = 'idle' | 'compressing' | 'uploading' | 'starting' | 'downloading';
export type JobFilter = 'all' | 'processing' | 'completed' | 'failed';

export function isTimedOut(job: Job): boolean {
  if (job.status !== 'processing' && job.status !== 'pending') return false;
  const created = new Date(job.created_at).getTime();
  return Date.now() - created > TIMEOUT_MS;
}

export function getEffectiveStatus(job: Job): string {
  if (isTimedOut(job)) return 'failed';
  return job.status;
}

export function timeAgo(dateStr: string, t: (key: string) => string): string {
  if (!dateStr) return '';
  const diff = Date.now() - new Date(dateStr).getTime();
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return `${sec}${t('analyze_page.agoSec')}`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}${t('analyze_page.agoMin')}`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return `${hours}${t('analyze_page.agoHour')}`;
  const days = Math.floor(hours / 24);
  return `${days}${t('analyze_page.agoDay')}`;
}

export function truncateTitle(s: string, max = 40): string {
  return s.length > max ? s.slice(0, max) + '...' : s;
}

export function useAnalyze() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Quota state
  const [quota, setQuota] = useState<QuotaResponse | null>(null);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);

  // Inline input state
  const [videoUrl, setVideoUrl] = useState('');
  const [error, setError] = useState('');
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);

  // Job list state
  const [jobs, setJobs] = useState<Job[]>([]);
  const [jobsLoading, setJobsLoading] = useState(true);
  const [jobFilter, setJobFilter] = useState<JobFilter>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectMode, setSelectMode] = useState(false);
  const [showInput, setShowInput] = useState(false);
  const [visibleCount, setVisibleCount] = useState(7);
  const pollingRef = useRef<Map<string, ReturnType<typeof setInterval>>>(new Map());
  const timeoutNotifiedRef = useRef<Set<string>>(new Set());

  const onDrop = useCallback((accepted: File[], rejected: FileRejection[]) => {
    setError('');
    if (rejected.length > 0) {
      const err = rejected[0].errors[0];
      setError(err.message.includes('size') ? t('analyze.error_size') : t('analyze.error_format'));
      return;
    }
    if (accepted.length > 0) {
      handleFileSubmit(accepted[0]);
    }
  }, [t]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop, accept: ACCEPTED_TYPES, maxSize: MAX_SIZE, multiple: false,
  });

  // Fetch jobs
  const fetchJobs = useCallback(async () => {
    try {
      const data = await listJobs();
      setJobs(data);
    } catch {
      // ignore
    } finally {
      setJobsLoading(false);
    }
  }, []);

  const fetchQuota = useCallback(async () => {
    try { setQuota(await getQuota()); } catch { /* ignore */ }
  }, []);

  useEffect(() => { fetchJobs(); fetchQuota(); }, [fetchJobs, fetchQuota]);

  // 분석 중인 job이 있으면 10초마다 자동 폴링
  useEffect(() => {
    const hasProcessing = jobs.some((j) => j.status === 'pending' || j.status === 'processing');
    if (!hasProcessing) return;
    const interval = setInterval(fetchJobs, 10000);
    return () => clearInterval(interval);
  }, [jobs, fetchJobs]);

  const handleDelete = async (jobId: string) => {
    if (!window.confirm(t('analyze_page.deleteConfirm'))) return;
    try {
      await deleteJob(jobId);
      setJobs((prev) => prev.filter((j) => j.id !== jobId));
      showToast(t('analyze_page.deleted'), 'success');
    } catch {
      showToast(t('analyze_page.deleteFailed'), 'error');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    if (!window.confirm(t('analyze_page.deleteMultiConfirm', { count: selectedIds.size }))) return;
    let ok = 0;
    for (const id of selectedIds) {
      try { await deleteJob(id); ok++; } catch { /* skip */ }
    }
    setJobs((prev) => prev.filter((j) => !selectedIds.has(j.id)));
    setSelectedIds(new Set());
    setSelectMode(false);
    showToast(t('analyze_page.deletedMulti', { count: ok }), 'success');
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  // Poll processing jobs with timeout check
  useEffect(() => {
    const processingJobs = jobs.filter((j) => j.status === 'processing' || j.status === 'pending');

    pollingRef.current.forEach((interval, id) => {
      if (!processingJobs.find((j) => j.id === id)) {
        clearInterval(interval);
        pollingRef.current.delete(id);
      }
    });

    processingJobs.forEach((job) => {
      if (pollingRef.current.has(job.id)) return;

      if (isTimedOut(job)) {
        return;
      }

      const interval = setInterval(async () => {
        if (isTimedOut(job)) {
          clearInterval(interval);
          pollingRef.current.delete(job.id);
          if (!timeoutNotifiedRef.current.has(job.id)) {
            timeoutNotifiedRef.current.add(job.id);
            showToast(t('analyze_page.analysisFailed'), 'error');
          }
          fetchJobs();
          return;
        }

        try {
          const updated = await getJobStatus(job.id);
          if (updated.status === 'completed' || updated.status === 'failed') {
            clearInterval(interval);
            pollingRef.current.delete(job.id);
            if (updated.status === 'failed') {
              showToast(t('analyze_page.analysisFailed'), 'error');
            }
            fetchJobs();
          }
        } catch { /* ignore */ }
      }, 5000);
      pollingRef.current.set(job.id, interval);
    });

    return () => {
      pollingRef.current.forEach((interval) => clearInterval(interval));
      pollingRef.current.clear();
    };
  }, [jobs, fetchJobs]);

  // Auto-start from URL params
  const autostartDone = useRef(false);
  useEffect(() => {
    const urlParam = searchParams.get('url');
    const autostart = searchParams.get('autostart');
    if (urlParam) {
      setVideoUrl(urlParam);
      if (autostart === 'true' && !autostartDone.current) {
        autostartDone.current = true;
        setTimeout(() => handleUrlSubmit(urlParam), 500);
      }
    }
  }, [searchParams]);

  async function handleFileSubmit(targetFile: File) {
    setError('');
    trigger('Analyze_Job_Start', { method: 'upload' });
    trigger('Analyze_Upload_Btn_Click', { file_size: targetFile.size, file_type: targetFile.type });
    if (typeof window.fbq === 'function') {
      window.fbq('track', 'InitiateCheckout', { content_name: 'Video Analysis', content_category: 'file_upload' });
    }
    try {
      setPhase('compressing');
      setProgress(0);
      const compressed = await compressTo480p(targetFile, (p) => { setProgress(Math.round(p.progress * 100)); });
      setPhase('uploading');
      setProgress(0);
      await createJob(compressed, (percent) => { setProgress(percent); if (percent === 100) setPhase('starting'); }, undefined, undefined, i18n.language);
      setPhase('idle');
      setProgress(0);
      fetchJobs();
      fetchQuota();
      window.dispatchEvent(new Event('wakalab:upload-complete'));
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      if (msg.includes('quota_exceeded') || msg.includes('403')) {
        setShowUpgradeModal(true);
        fetchQuota();
      } else if (msg.includes('Failed to fetch') || msg.includes('NetworkError')) setError(t('analyze.error_network'));
      else if (msg.includes('401') || msg.includes('Unauthorized')) setError(t('analyze.error_auth'));
      else setError(msg || t('analyze.error_generic'));
      setPhase('idle');
      setProgress(0);
    }
  }

  async function handleUrlSubmit(url?: string) {
    const targetUrl = (url || videoUrl).trim();
    if (!targetUrl) return;
    setError('');
    trigger('Analyze_Job_Start', { method: 'url' });
    trigger('Analyze_URL_Input_Submit', { url: targetUrl });
    if (typeof window.fbq === 'function') {
      window.fbq('track', 'InitiateCheckout', { content_name: 'Video Analysis', content_category: 'url_submit' });
    }
    try {
      setPhase('downloading');
      setProgress(0);
      await createJobFromUrl(targetUrl, undefined, undefined, undefined, i18n.language);
      setPhase('idle');
      setProgress(0);
      setVideoUrl('');
      fetchJobs();
      fetchQuota();
      window.dispatchEvent(new Event('wakalab:upload-complete'));
    } catch (e) {
      const msg = e instanceof Error ? e.message : '';
      if (msg.includes('quota_exceeded') || msg.includes('403')) {
        setShowUpgradeModal(true);
        fetchQuota();
      } else if (msg.includes('Failed to fetch') || msg.includes('NetworkError')) setError(t('analyze.error_network'));
      else if (msg.includes('401') || msg.includes('Unauthorized')) setError(t('analyze.error_auth'));
      else setError(msg || t('analyze.error_generic'));
      setPhase('idle');
      setProgress(0);
    }
  }

  const busy = phase !== 'idle';
  const statusText = phase === 'compressing' ? t('analyze.phase_compressing')
    : phase === 'uploading' ? t('analyze.phase_uploading')
    : phase === 'downloading' ? t('analyze.phase_downloading')
    : phase === 'starting' ? t('analyze.phase_starting') : '';

  const allFilteredJobs = jobs.filter((j) => {
    const status = getEffectiveStatus(j);
    if (jobFilter === 'processing') return status === 'processing' || status === 'pending';
    if (jobFilter === 'completed') return status === 'completed';
    if (jobFilter === 'failed') return status === 'failed';
    return true;
  });
  const filteredJobs = allFilteredJobs.slice(0, visibleCount);
  const hasMore = visibleCount < allFilteredJobs.length;

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredJobs.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredJobs.map((j) => j.id)));
    }
  };

  return {
    // State
    quota, showUpgradeModal, setShowUpgradeModal,
    videoUrl, setVideoUrl, error,
    phase, progress, busy, statusText,
    jobs, jobsLoading, jobFilter, setJobFilter,
    selectedIds, selectMode, setSelectMode, setSelectedIds,
    showInput, setShowInput,
    filteredJobs, allFilteredJobs, hasMore,
    loadMore: () => setVisibleCount((c) => c + 5),
    // Dropzone
    getRootProps, getInputProps, isDragActive,
    // Actions
    fetchQuota,
    handleUrlSubmit: () => handleUrlSubmit(),
    handleDelete,
    handleBulkDelete,
    toggleSelect, toggleSelectAll,
    navigate,
    t,
  };
}
