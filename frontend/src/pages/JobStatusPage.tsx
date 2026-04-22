import { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Loader2, CheckCircle2, XCircle, RefreshCw } from 'lucide-react';
import { getJob, subscribeJobProgress } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import ExtraInfoForm from '../components/ExtraInfoForm';
import { trigger } from '../lib/tracker/trigger';
import type { Job, PhaseLog } from '../types';

/** Per-phase state derived from SSE events. */
interface PhaseState {
  status: 'pending' | 'running' | 'success' | 'fail';
  duration_ms: number | null;
}


export default function JobStatusPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const { extraInfoCompleted, refreshProfile } = useAuth();
  const [job, setJob] = useState<Job | null>(null);
  const [phases, setPhases] = useState<Record<string, PhaseState>>({});
  const [sseConnected, setSseConnected] = useState(false);
  const [extraInfoDone, setExtraInfoDone] = useState(false);
  const esRef = useRef<EventSource | null>(null);

  // Initial job fetch
  useEffect(() => {
    if (!id) return;
    trigger('Analyze_Job_Waiting_Page_View', { job_id: id });
    getJob(id).then(setJob).catch(() => {});
  }, [id]);

  // SSE subscription
  useEffect(() => {
    if (!id || !job) return;
    if (job.status === 'completed' || job.status === 'failed') return;

    let cancelled = false;

    subscribeJobProgress(id, (event) => {
      if (cancelled) return;

      if (event.type === 'phase') {
        const p = event as PhaseLog;
        setPhases((prev) => ({
          ...prev,
          [p.phase_name]: { status: p.status, duration_ms: p.duration_ms },
        }));
      } else if (event.type === 'done') {
        // Refresh job to get final status
        getJob(id).then((updated) => {
          setJob(updated);
          if (updated.status === 'completed') {
            trigger('Analyze_Job_Complete', { job_id: id });
            setTimeout(() => navigate(`/app/results/${id}`), 1200);
          }
        }).catch(() => {});
        esRef.current?.close();
      }
    }).then((es) => {
      if (cancelled) { es.close(); return; }
      esRef.current = es;
      setSseConnected(true);
    }).catch(() => {});

    return () => {
      cancelled = true;
      esRef.current?.close();
      esRef.current = null;
    };
  }, [id, job?.status, navigate]);

  // Fallback polling if SSE not connected after 5s
  useEffect(() => {
    if (!id || !job || sseConnected) return;
    if (job.status === 'completed' || job.status === 'failed') return;

    const timer = setTimeout(() => {
      if (sseConnected) return;
      // Fallback: poll job status
      const interval = setInterval(async () => {
        try {
          const data = await getJob(id);
          setJob(data);
          if (data.status === 'completed') {
            clearInterval(interval);
            setTimeout(() => navigate(`/app/results/${id}`), 800);
          }
          if (data.status === 'failed') clearInterval(interval);
        } catch { /* ignore */ }
      }, 3000);
      return () => clearInterval(interval);
    }, 5000);

    return () => clearTimeout(timer);
  }, [id, job, sseConnected, navigate]);

  const lang = i18n.language === 'ko' ? 'ko' : 'en';

  // 페이즈 데이터는 메시지/단계 표시용
  const hasPhaseData = Object.keys(phases).length > 0;

  // % 진행률은 시간 기반으로 통일 (리스트의 ProcessingProgress와 동일)
  const ESTIMATED_DURATION_SEC = 90;
  const [elapsedPct, setElapsedPct] = useState(0);
  useEffect(() => {
    if (!job?.started_at && !job?.created_at) return;
    const start = new Date(job.started_at || job.created_at).getTime();
    const tick = () => {
      const elapsed = (Date.now() - start) / 1000;
      const t = elapsed / ESTIMATED_DURATION_SEC;
      const p = t < 1
        ? Math.round(t * 95)
        : Math.round(95 + (1 - Math.exp(-(t - 1) * 0.4)) * 4);
      setElapsedPct(Math.min(99, p));
    };
    tick();
    const id2 = setInterval(tick, 1000);
    return () => clearInterval(id2);
  }, [job?.started_at, job?.created_at]);

  if (!job) {
    return (
      <div className="max-w-md mx-auto px-4 sm:px-6 py-24 text-center">
        <div className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-sm">
          <div className="w-12 h-12 bg-blue-50 border border-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
          </div>
          <h2 className="text-lg font-bold text-gray-900 mb-2">{t('jobStatus.preparing_title')}</h2>
          <p className="text-sm text-gray-500">{t('jobStatus.preparing_desc')}</p>
        </div>
      </div>
    );
  }

  // Failed state
  if (job.status === 'failed') {
    trigger('Analyze_Job_Error', { job_id: id });
    return (
      <div className="max-w-md mx-auto px-4 sm:px-6 py-24 text-center">
        <div className="bg-white border border-gray-200 rounded-2xl p-10 shadow-sm">
          <div className="w-14 h-14 bg-red-50 border border-red-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <XCircle className="w-7 h-7 text-red-500" />
          </div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">{t('jobStatus.failed_title')}</h2>
          <p className="text-gray-500 text-sm mb-6">
            {job.error_message || t('jobStatus.failed_desc')}
          </p>
          <Link
            to={`${lang === 'ko' ? '' : `/${lang}`}/analyze`}
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-lg transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            {t('jobStatus.retry')}
          </Link>
        </div>
      </div>
    );
  }

  // Completed state
  if (job.status === 'completed') {
    return (
      <div className="max-w-md mx-auto px-4 sm:px-6 py-24 text-center">
        <div className="bg-white border border-gray-200 rounded-2xl p-10 shadow-sm">
          <div className="w-14 h-14 bg-green-50 border border-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle2 className="w-7 h-7 text-green-500" />
          </div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">{t('jobStatus.completed_title')}</h2>
          <p className="text-gray-500 text-sm">{t('jobStatus.completed_desc')}</p>
        </div>
      </div>
    );
  }

  // Processing / Pending state — phase stepper
  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-12">
      <div className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-sm">
        {/* Header */}
        <div className="text-center mb-6">
          <div className="relative w-12 h-12 mx-auto mb-4">
            <div className="w-12 h-12 bg-blue-50 border border-blue-100 rounded-full flex items-center justify-center">
              <Loader2 className="w-6 h-6 text-blue-600 animate-spin" />
            </div>
          </div>
          <h2 className="text-lg font-bold text-gray-900">
            {t('jobStatus.processing_title')}
          </h2>
          {hasPhaseData && (
            <p className="text-sm text-gray-400 mt-1">
              {elapsedPct}% {lang === 'ko' ? '완료' : 'complete'}
            </p>
          )}
        </div>

        {/* Progress bar */}
        {hasPhaseData && (
          <div className="h-2 bg-gray-100 rounded-full overflow-hidden mb-6">
            <div
              className="h-full bg-blue-600 rounded-full transition-all duration-500"
              style={{ width: `${elapsedPct}%` }}
            />
          </div>
        )}

        {/* Progress status messages — friendly, no internal details */}
        {hasPhaseData ? (
          <div className="text-center py-4">
            {(() => {
              const pct = elapsedPct;
              const messages = lang === 'ko' ? [
                { threshold: 10, text: '영상을 다운로드하고 있어요...', sub: '잠시만 기다려주세요' },
                { threshold: 25, text: '영상 구조를 파악하고 있어요...', sub: '컷, 장면 전환을 분석 중' },
                { threshold: 45, text: '시각 요소를 분석하고 있어요...', sub: '화면 구성과 변화를 읽는 중' },
                { threshold: 65, text: '스크립트와 소구 전략을 분석 중...', sub: '어떤 메시지로 설득하는지 파악 중' },
                { threshold: 85, text: 'AI가 코칭을 작성하고 있어요...', sub: '거의 다 됐어요!' },
                { threshold: 100, text: '분석이 거의 완료되었습니다!', sub: '결과를 정리하는 중...' },
              ] : [
                { threshold: 10, text: 'Downloading video...', sub: 'Please wait' },
                { threshold: 25, text: 'Analyzing video structure...', sub: 'Detecting cuts and scenes' },
                { threshold: 45, text: 'Analyzing visual elements...', sub: 'Reading composition and dynamics' },
                { threshold: 65, text: 'Analyzing script & persuasion...', sub: 'Understanding the message strategy' },
                { threshold: 85, text: 'AI is writing coaching...', sub: 'Almost there!' },
                { threshold: 100, text: 'Almost done!', sub: 'Wrapping up results...' },
              ];
              const msg = messages.find(m => pct <= m.threshold) || messages[messages.length - 1];
              return (
                <>
                  <p className="text-sm text-gray-600 font-medium">{msg.text}</p>
                  <p className="text-xs text-gray-400 mt-1">{msg.sub}</p>
                </>
              );
            })()}
          </div>
        ) : (
          /* No SSE data yet — pending/waiting state */
          <div className="text-center py-4">
            <p className="text-sm text-gray-600 font-medium">{t('jobStatus.pending_desc')}</p>
            <p className="text-xs text-gray-400 mt-1">{t('jobStatus.pending_eta')}</p>
          </div>
        )}

        {/* Video name */}
        {job.video_name && (
          <div className="mt-6 pt-5 border-t border-gray-100 text-left">
            <p className="text-xs text-gray-400 mb-1">{t('jobStatus.video_label')}</p>
            <p className="text-sm text-gray-700 font-medium truncate">{job.video_name}</p>
          </div>
        )}
      </div>

      {/* 추가정보 폼 — 분석 대기 중 & 미완료 시 */}
      {!extraInfoCompleted && !extraInfoDone && (
        <ExtraInfoForm onDone={() => { setExtraInfoDone(true); refreshProfile(); }} />
      )}
    </div>
  );
}
