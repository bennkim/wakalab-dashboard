import { useState, useEffect, useRef } from 'react';
import { FileVideo, AlertCircle, Link2, Loader2, Filter, ChevronRight, Upload, Trash2, CheckSquare, Square, Crown, ArrowRight, Youtube, Music2, Instagram, Facebook } from 'lucide-react';
import { WakaLabLogo } from '../components/ui/WakaLabLogo';
import { useAnalyze, getEffectiveStatus, timeAgo, truncateTitle } from '../hooks/useAnalyze';
import SEOHead from '../components/SEOHead';
import ProTrialModal from '../components/quota/ProTrialModal';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Card } from '../components/ui/Card';


export default function AnalyzePage() {
  const {
    quota, showUpgradeModal, setShowUpgradeModal,
    videoUrl, setVideoUrl, error,
    phase, progress, busy, statusText,
    jobsLoading, jobFilter, setJobFilter,
    selectedIds, selectMode, setSelectMode, setSelectedIds,
    filteredJobs, hasMore, loadMore,
    getRootProps, getInputProps, isDragActive,
    handleUrlSubmit, handleDelete, handleBulkDelete,
    toggleSelect, toggleSelectAll,
    fetchQuota,
    navigate, t,
  } = useAnalyze();

  // 소스 URL 또는 채널명에서 플랫폼 감지 → 아이콘
  function getPlatformIcon(job: { source_url?: string | null; channel_name?: string | null }) {
    const src = (job.source_url || '').toLowerCase();
    const ch = (job.channel_name || '').toLowerCase();
    if (src.includes('tiktok') || ch === 'tiktok') return <Music2 className="w-3 h-3 text-pink-500" strokeWidth={2.5} />;
    if (src.includes('youtube') || src.includes('youtu.be') || ch === 'youtube') return <Youtube className="w-3 h-3 text-red-500" strokeWidth={2.5} />;
    if (src.includes('instagram') || src.includes('instagr.am') || ch === 'instagram') return <Instagram className="w-3 h-3 text-fuchsia-500" strokeWidth={2.5} />;
    if (src.includes('facebook') || src.includes('fb.watch') || ch === 'facebook') return <Facebook className="w-3 h-3 text-blue-600" strokeWidth={2.5} />;
    return null;
  }

  const quotaExhausted = (() => {
    if (!quota?.quotas?.analyze) return false;
    const { used = 0, base = 0, bonus = 0 } = quota.quotas.analyze;
    return used >= base + bonus;
  })();

  // 스크롤에 따라 업로드 영역 컴팩트 모드 토글 — Hero 영역(40vh) 지나야 활성
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const calc = () => {
      // Hero가 약 40vh이므로 그 절반 지났을 때 컴팩트 (모바일/데스크탑 동일)
      const threshold = Math.max(120, window.innerHeight * 0.35);
      setCompact(window.scrollY > threshold);
    };
    calc();
    window.addEventListener('scroll', calc, { passive: true });
    window.addEventListener('resize', calc);
    return () => {
      window.removeEventListener('scroll', calc);
      window.removeEventListener('resize', calc);
    };
  }, []);

  return (
    <div className="max-w-5xl mx-auto">
      <SEOHead page="analyze" />

      {/* Pro 체험 모달 */}
      {showUpgradeModal && (
        <ProTrialModal
          onClose={() => setShowUpgradeModal(false)}
          onActivated={fetchQuota}
        />
      )}

      {/* Hero: 로고만 — 스크롤 시 페이드 아웃 (transform/opacity만 사용 — layout reflow 없음) */}
      <div
        className={`flex flex-col items-center justify-center w-full min-h-[40vh] will-change-[opacity,transform] ${compact ? 'opacity-0 -translate-y-4 pointer-events-none' : 'opacity-100 translate-y-0'}`}
        style={{ transition: 'opacity 400ms ease-out, transform 400ms ease-out' }}
      >
        <div className="flex flex-col items-center text-center pt-8 sm:pt-12 pb-6">
          <WakaLabLogo className="w-48 h-16 sm:w-64 sm:h-24 mb-4" />
        {quota && (
          <div className="flex items-center gap-2 mt-2">
            {quota.quotas?.analyze && (() => {
              const { used = 0, base = 0, bonus = 0 } = quota.quotas.analyze;
              const limit = base + bonus;
              if (limit >= 1000) return null;
              const remaining = Math.max(0, limit - used);
              return (
                <Badge variant={remaining === 0 ? 'error' : 'default'} size="sm">
                  {t('analyze_page.quotaRemaining', { remaining, limit })}
                </Badge>
              );
            })()}
            <Badge variant={quota.plan === 'free' ? 'default' : 'success'} size="sm">
              {quota.plan === 'free' ? 'Free' : quota.plan === 'pro' ? 'Pro' : quota.plan.charAt(0).toUpperCase() + quota.plan.slice(1)}
            </Badge>
          </div>
        )}
        </div>
      </div>

      {/* compact 시 fixed가 되면서 빠지는 자리 placeholder (탑바 56 + 컴팩트 바 ~50) */}
      {compact && <div className="h-[110px]" />}

      {/* Input area — compact 시 탑바와 한 몸처럼 움직이도록 fixed top-14 + 같은 흰 배경, 하단에만 border */}
      <div
        className={`will-change-[opacity,transform] ${
          compact
            ? 'fixed top-14 left-0 right-0 z-20 bg-white border-b border-gray-200/60 px-4 sm:px-6 lg:px-8 py-2 shadow-[0_4px_12px_-8px_rgba(0,0,0,0.08)]'
            : 'mb-8'
        }`}
        style={{ transition: 'opacity 250ms ease-out' }}
      >
        <div className={compact ? 'max-w-5xl mx-auto' : ''}>
      {/* Input area — 항상 업로드 형태 유지 */}
      {quotaExhausted ? (
        <div className="mb-8 w-full">
          {/* 드롭존 자리에 업그레이드 카드 */}
          <div
            onClick={() => setShowUpgradeModal(true)}
            className="relative rounded-2xl border-2 border-dashed border-gray-200 hover:border-gray-400 text-center cursor-pointer transition-all py-12 sm:py-16 px-6"
          >
            <div className="mx-auto mb-3 w-16 h-16 rounded-2xl bg-gray-100 flex items-center justify-center">
              <Crown className="w-7 h-7 text-amber-500" />
            </div>
            <p className="text-base font-semibold text-gray-900 mb-1">
              Pro 플랜으로 업그레이드
            </p>
            <p className="text-xs text-gray-500 mb-4">
              무료 분석 5회를 모두 사용하셨습니다
            </p>
            <span className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-gray-900 text-white text-sm font-medium rounded-full">
              Pro 시작하기 <ArrowRight className="w-4 h-4" />
            </span>
          </div>

          {/* URL 입력 (비활성) */}
          <div className="flex items-center gap-3 my-4">
            <div className="flex-1 h-px bg-gray-200" />
            <span className="text-xs text-gray-400">{t('common.or')}</span>
            <div className="flex-1 h-px bg-gray-200" />
          </div>
          <div className="flex gap-2 opacity-50 pointer-events-none">
            <div className="flex-1 relative">
              <Link2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="url"
                disabled
                placeholder="Pro 플랜에서 URL 분석을 이용할 수 있습니다"
                className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-400 bg-gray-50"
              />
            </div>
          </div>
        </div>
      ) : busy ? (
        <Card padding="md" className="mb-8 w-full">
          <div>
            <div className="flex justify-between text-sm text-gray-700 mb-2">
              <span>{statusText}</span>
              {(phase === 'uploading' || phase === 'compressing') && <span>{progress}%</span>}
              {phase === 'downloading' && <span className="animate-pulse">⏳</span>}
            </div>
            <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
              <div className={`h-full rounded-full transition-all duration-300 ${phase === 'starting' ? 'bg-emerald-500' : phase === 'compressing' ? 'bg-amber-500' : 'bg-gray-900'}`} style={{ width: (phase === 'starting' || phase === 'downloading') ? '100%' : `${progress}%` }} />
            </div>
          </div>
        </Card>
      ) : (
        <div className="w-full">
          {/* 드롭존 — 영상 업로드 강조 */}
          <div
            {...getRootProps()}
            className={`relative text-center cursor-pointer transition-all ${
              compact
                ? 'rounded-lg border border-dashed py-1.5 px-4'
                : 'rounded-2xl border-2 border-dashed py-12 sm:py-16 px-6'
            } ${
              isDragActive ? 'border-gray-900 bg-gray-50 scale-[1.01]' : 'border-gray-200 hover:border-gray-400 hover:bg-gray-50/50'
            }`}
          >
            <input {...getInputProps()} />
            {!compact && (
              <div className="mx-auto mb-3 w-16 h-16 rounded-2xl bg-gray-100 flex items-center justify-center">
                <Upload className="w-7 h-7 text-gray-400" />
              </div>
            )}
            <p className={`font-semibold text-gray-900 ${compact ? 'text-sm flex items-center justify-center gap-2' : 'text-base mb-1'}`}>
              {compact && <Upload className="w-4 h-4 text-gray-500" />}
              영상을 올리고 분석 시작하기
            </p>
            {!compact && (
              <>
                <p className="text-xs text-gray-400">드래그하거나 클릭 · MP4, MOV, WebM · 최대 200MB</p>
                <p className="text-xs text-gray-400 mt-4">AI가 영상의 구조, 훅, 소구점을 자동으로 분석해드려요</p>
              </>
            )}
          </div>

          {/* 구분선 + URL 입력 */}
          <div className={`flex items-center gap-3 ${compact ? 'my-2' : 'my-4'}`}>
            <div className="flex-1 h-px bg-gray-200" />
            <span className="text-xs text-gray-400">{t('common.or')}</span>
            <div className="flex-1 h-px bg-gray-200" />
          </div>

          <div className="flex gap-2">
            <div className="flex-1 relative">
              <Link2 className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="url"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleUrlSubmit()}
                placeholder="YouTube, TikTok, Instagram URL 붙여넣기"
                className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-700 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-900/10 focus:border-gray-300"
              />
            </div>
            <Button
              variant="primary"
              size="md"
              onClick={() => handleUrlSubmit()}
              disabled={!videoUrl.trim()}
              className="!rounded-xl shrink-0"
            >
              {t('analyze_page.analyze')}
            </Button>
          </div>

          {error && (
            <div className="mt-3 flex items-center gap-2 text-red-600 text-sm bg-red-50 border border-red-100 rounded-lg px-3 py-2">
              <AlertCircle className="w-4 h-4 shrink-0" />{error}
            </div>
          )}
        </div>
      )}
        </div>
      </div>{/* fixed wrapper end */}

      {/* Filter tabs + select mode */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex gap-1">
          {([
            { key: 'all' as const, label: t('analyze_page.filterAll') },
            { key: 'processing' as const, label: t('analyze_page.filterProcessing') },
            { key: 'completed' as const, label: t('analyze_page.filterCompleted') },
            { key: 'failed' as const, label: t('analyze_page.filterFailed') },
          ]).map((f) => (
            <Button
              key={f.key}
              variant={jobFilter === f.key ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => setJobFilter(f.key)}
              className={`!rounded-md ${jobFilter !== f.key ? '!bg-gray-100 !text-gray-500 hover:!bg-gray-200' : ''}`}
            >
              {f.label}
            </Button>
          ))}
        </div>
        <Button
          variant={selectMode ? 'danger' : 'ghost'}
          size="sm"
          onClick={() => { setSelectMode(!selectMode); setSelectedIds(new Set()); }}
          className={`!rounded-md ${selectMode ? '!bg-red-50 !text-red-600' : '!bg-gray-100 !text-gray-500 hover:!text-gray-600 hover:!bg-gray-200'}`}
        >
          {selectMode ? t('common.cancel') : t('common.select')}
        </Button>
      </div>

      {/* Bulk action bar */}
      {selectMode && (
        <div className="flex items-center justify-between mb-3 px-4 py-2.5 bg-gray-50 rounded-lg border border-gray-200">
          <button onClick={toggleSelectAll} className="flex items-center gap-2 text-xs text-gray-700">
            {selectedIds.size === filteredJobs.length && filteredJobs.length > 0
              ? <CheckSquare className="w-4 h-4 text-gray-900" />
              : <Square className="w-4 h-4 text-gray-400" />}
            {selectedIds.size > 0 ? t('analyze_page.selected', { count: selectedIds.size }) : t('common.selectAll')}
          </button>
          <Button
            variant="danger"
            size="sm"
            onClick={handleBulkDelete}
            disabled={selectedIds.size === 0}
            className="!rounded-lg"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {t('analyze_page.deleteSelected', { count: selectedIds.size })}
          </Button>
        </div>
      )}

      {/* Job list */}
      {jobsLoading ? (
        <div className="flex flex-col items-center justify-center py-20 gap-3 min-h-screen">
          <div className="w-6 h-6 border-2 border-gray-200 border-t-gray-500 rounded-full animate-spin" />
          <p className="text-sm text-gray-400">{t('analyze_page.loading_guide')}</p>
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center min-h-screen">
          <Filter className="w-10 h-10 text-gray-200 mb-4" />
          <p className="text-sm text-gray-500">
            {jobFilter === 'all' ? t('analyze_page.emptyAll') :
             jobFilter === 'processing' ? t('analyze_page.emptyProcessing') :
             jobFilter === 'completed' ? t('analyze_page.emptyCompleted') :
             t('analyze_page.emptyFailed')}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden sm:block">
            <table className="w-full">
              <thead>
                <tr className="text-left text-sm font-medium text-gray-500 border-b border-gray-200">
                  {selectMode && <th className="py-3 w-8"></th>}
                  <th className="py-3 w-16"></th>
                  <th className="py-3 px-3">{t('analyze_page.colTitle')}</th>
                  <th className="py-3 px-3 w-32">{t('analyze_page.colChannel')}</th>
                  <th className="py-3 px-3 w-40">{t('analyze_page.colStatus')}</th>
                  <th className="py-3 px-3 w-28">{t('analyze_page.colDate')}</th>
                  <th className="py-3 w-10"></th>
                </tr>
              </thead>
              <tbody>
                {filteredJobs.map((job, idx) => {
                  const status = getEffectiveStatus(job);
                  return (
                    <tr
                      key={job.id}
                      onClick={() => {
                        if (selectMode) { toggleSelect(job.id); return; }
                        if (status === 'completed') navigate(`/app/results/${job.id}`);
                        else if (status === 'processing' || status === 'pending') navigate(`/app/jobs/${job.id}`);
                      }}
                      className={`border-b border-gray-50 cursor-pointer hover:bg-gray-50 transition-colors ${
                        idx % 2 === 1 ? 'bg-[rgba(249,250,251,0.5)]' : ''
                      } ${selectedIds.has(job.id) ? 'bg-red-50/50' : ''}`}
                    >
                      {selectMode && (
                        <td className="py-3">
                          {selectedIds.has(job.id)
                            ? <CheckSquare className="w-4 h-4 text-red-500" />
                            : <Square className="w-4 h-4 text-gray-300" />}
                        </td>
                      )}
                      <td className="py-3">
                        <div className="w-12 h-16 rounded overflow-hidden bg-gray-100 flex items-center justify-center">
                          {job.thumbnail_url
                            ? <img src={job.thumbnail_url} alt="" className="w-full h-full object-contain bg-black" />
                            : <FileVideo className="w-5 h-5 text-gray-300" />}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <p className="text-sm font-medium text-gray-900 truncate max-w-[300px]">
                          {truncateTitle(job.title || job.product_name || job.video_name || 'Untitled')}
                        </p>
                      </td>
                      <td className="py-3 px-3">
                        {job.channel_name ? (
                          <span className="inline-flex items-center gap-1 text-sm text-gray-500">
                            @{job.channel_name}
                            {getPlatformIcon(job)}
                          </span>
                        ) : (
                          <span className="text-sm text-gray-400">{t('common.upload')}</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {status === 'completed' && <Badge variant="success" size="sm">{t('analyze_page.completed')}</Badge>}
                        {(status === 'processing' || status === 'pending') && (
                          <ProcessingProgress startedAt={job.started_at || job.created_at} />
                        )}
                        {status === 'failed' && <Badge variant="error" size="sm">{t('analyze_page.failed')}</Badge>}
                      </td>
                      <td className="py-3 px-3 text-sm text-gray-500">{timeAgo(job.created_at, t)}</td>
                      <td className="py-3">
                        {!selectMode && (
                          <button onClick={(e) => { e.stopPropagation(); handleDelete(job.id); }} className="text-gray-300 hover:text-red-500 transition-colors p-1.5 rounded-lg hover:bg-red-50">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile list */}
          <div className="sm:hidden space-y-2">
            {filteredJobs.map((job) => {
              const status = getEffectiveStatus(job);
              return (
                <div
                  key={job.id}
                  onClick={() => {
                    if (selectMode) { toggleSelect(job.id); return; }
                    if (status === 'completed') navigate(`/app/results/${job.id}`);
                    else if (status === 'processing' || status === 'pending') navigate(`/app/jobs/${job.id}`);
                  }}
                  className={`w-full flex items-center gap-3 p-3 bg-white rounded-lg border cursor-pointer transition-all text-left group overflow-hidden ${
                    selectedIds.has(job.id) ? 'border-red-300 bg-red-50/30' : 'border-gray-100 hover:border-gray-300 hover:shadow-sm'
                  }`}
                >
                  {/* Checkbox */}
                  {selectMode && (
                    <div className="shrink-0">
                      {selectedIds.has(job.id)
                        ? <CheckSquare className="w-5 h-5 text-red-500" />
                        : <Square className="w-5 h-5 text-gray-300" />}
                    </div>
                  )}
                  {/* Thumbnail */}
                  <div className="w-14 h-20 rounded-lg overflow-hidden bg-gray-100 shrink-0 flex items-center justify-center">
                    {job.thumbnail_url ? (
                      <img src={job.thumbnail_url} alt="" className="w-full h-full object-contain bg-black" />
                    ) : (
                      <FileVideo className="w-7 h-7 text-gray-300" />
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    {/* Channel badge */}
                    {job.channel_name && (
                      <Badge variant="default" size="sm" className="mb-1 inline-flex items-center gap-1">
                        @{job.channel_name}
                        {getPlatformIcon(job)}
                      </Badge>
                    )}
                    {/* Title */}
                    <p className="text-sm font-semibold text-gray-900 line-clamp-2 leading-snug break-all">
                      {truncateTitle(job.title || job.product_name || job.video_name || 'Untitled')}
                    </p>
                    {/* Status + Dates */}
                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      {status === 'completed' && (
                        <Badge variant="success" size="sm">✅ {t('analyze_page.completed')}</Badge>
                      )}
                      {(status === 'processing' || status === 'pending') && (
                        <div className="w-full mt-1">
                          <ProcessingProgress startedAt={job.started_at || job.created_at} />
                        </div>
                      )}
                      {status === 'failed' && (
                        <Badge variant="error" size="sm">❌ {t('analyze_page.failed')}</Badge>
                      )}
                      <span className="text-[10px] text-gray-500">{t('analyze_page.analyzedAt')}: {timeAgo(job.created_at, t)}</span>
                      {job.posted_at && (
                        <span className="text-[10px] text-gray-500">· {t('analyze_page.postedAt')}: {timeAgo(job.posted_at, t)}</span>
                      )}
                      {!job.channel_name && (
                        <span className="text-[10px] text-gray-400">· {t('common.upload')}</span>
                      )}
                    </div>
                  </div>

                  {status === 'completed' && <ChevronRight className="w-5 h-5 text-gray-300 group-hover:text-gray-500 transition-colors" />}
                  {!selectMode && (
                    <button onClick={(e) => { e.stopPropagation(); handleDelete(job.id); }} className="shrink-0 text-gray-400 hover:text-red-500 active:text-red-600 transition-all p-2 -mr-2 rounded-lg hover:bg-red-50" title={t('common.delete')}><Trash2 className="w-5 h-5" /></button>
                  )}
                </div>
              );
            })}
          </div>

          {/* 무한 스크롤 트리거 */}
          {hasMore && <ScrollTrigger onVisible={loadMore} />}
        </>
      )}
    </div>
  );
}

const ESTIMATED_DURATION_SEC = 90;

function ProcessingProgress({ startedAt }: { startedAt: string }) {
  const [pct, setPct] = useState(0);

  useEffect(() => {
    function calc() {
      const start = new Date(startedAt).getTime();
      const elapsed = (Date.now() - start) / 1000;
      const t = elapsed / ESTIMATED_DURATION_SEC;
      // 0~95%: 선형, 이후 점근적으로 99%까지 천천히 차오름 (절대 100% 안 됨 — 완료는 백엔드 신호로만)
      const p = t < 1
        ? Math.round(t * 95)
        : Math.round(95 + (1 - Math.exp(-(t - 1) * 0.4)) * 4);
      setPct(Math.min(99, p));
    }
    calc();
    const interval = setInterval(calc, 2000);
    return () => clearInterval(interval);
  }, [startedAt]);

  return (
    <div className="w-full">
      <div className="flex items-center gap-2 mb-1">
        <Loader2 className="w-3 h-3 animate-spin text-blue-500 shrink-0" />
        <span className="text-xs text-gray-600">분석 중</span>
        <span className="text-xs font-semibold text-gray-900 ml-auto">{pct}%</span>
      </div>
      <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
        <div className="h-full bg-blue-500 rounded-full transition-all duration-1000" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function ScrollTrigger({ onVisible }: { onVisible: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && !loading) {
          setLoading(true);
          setTimeout(() => {
            onVisible();
            setLoading(false);
          }, 1500);
        }
      },
      { rootMargin: '600px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [onVisible, loading]);

  return (
    <div ref={ref} className="flex justify-center py-4">
      {loading && <Loader2 className="w-5 h-5 animate-spin text-gray-300" />}
    </div>
  );
}
