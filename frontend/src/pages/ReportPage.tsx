import { useEffect, useState, useRef, useCallback, lazy, Suspense } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { RefreshCw, ArrowLeftRight, FileText, Pencil, Crown, X, Info, Lock } from 'lucide-react';
import { ReportSkeleton } from '../components/ui/Skeleton';
import { getResult, getQuota } from '../lib/api';
import type { QuotaResponse } from '../lib/api/analyze';
import { supabase } from '../lib/supabase';
import { trigger } from '../lib/tracker/trigger';
import type { RecipeJSON } from '../types/recipe';
import { renderRichText } from '../lib/recipe-utils';
import TabUnified from '../components/Report/tabs/TabUnified';
import TabFormula from '../components/Report/tabs/TabFormula';
import TabAnalysis from '../components/Report/tabs/TabAnalysis';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui/tabs';
import { Dialog, DialogContent, DialogTitle } from '../components/ui/dialog';
import ScriptModal from '../components/Report/ScriptModal';
import ProTrialModal from '../components/quota/ProTrialModal';

const ComparePage = lazy(() => import('./ComparePage'));
const GuideReportPage = lazy(() => import('./GuideReportPage'));

/* ── Main Component ───────────────────────── */

export default function ReportPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const TABS = [
    { key: 'analysis', label: t('tab.analysis') },
    { key: 'formula', label: t('tab.formula') },
    { key: 'unified', label: '종합 리포트' },
  ] as const;

  type ExtraTab = 'compare' | 'guide';

  type TabKey = (typeof TABS)[number]['key'] | ExtraTab;
  const [recipe, setRecipe] = useState<RecipeJSON | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [thumbnails, setThumbnails] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('analysis');
  const videoRef = useRef<HTMLVideoElement>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hoverBlockIndex, setHoverBlockIndex] = useState<number | null>(null);
  const [metricsOpen, setMetricsOpen] = useState(false);
  const [videoAspect, setVideoAspect] = useState<number | null>(null);

  // PIP 드래그 위치 (null이면 기본 우상단) + 사용자 줌 배율
  const [pipPos, setPipPos] = useState<{ x: number; y: number } | null>(null);
  const [pipScale, setPipScale] = useState(1); // 0.5 ~ 3
  const pipGestureRef = useRef<{
    mode: 'drag' | 'pinch' | null;
    startX: number; startY: number;
    origX: number; origY: number;
    pinchDist: number; pinchScale: number;
  }>({ mode: null, startX: 0, startY: 0, origX: 0, origY: 0, pinchDist: 0, pinchScale: 1 });

  const handlePipTouchStart = useCallback((e: React.TouchEvent) => {
    const wrapper = e.currentTarget as HTMLElement;
    const rect = wrapper.getBoundingClientRect();
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pipGestureRef.current = {
        mode: 'pinch',
        startX: 0, startY: 0, origX: 0, origY: 0,
        pinchDist: Math.hypot(dx, dy),
        pinchScale: pipScale,
      };
    } else if (e.touches.length === 1) {
      pipGestureRef.current = {
        mode: 'drag',
        startX: e.touches[0].clientX,
        startY: e.touches[0].clientY,
        origX: rect.left,
        origY: rect.top,
        pinchDist: 0,
        pinchScale: pipScale,
      };
    }
  }, [pipScale]);
  const handlePipTouchMove = useCallback((e: React.TouchEvent) => {
    const g = pipGestureRef.current;
    if (g.mode === 'pinch' && e.touches.length === 2) {
      e.preventDefault();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const ratio = dist / (g.pinchDist || 1);
      setPipScale(Math.max(0.5, Math.min(3, g.pinchScale * ratio)));
    } else if (g.mode === 'drag' && e.touches.length === 1) {
      e.preventDefault();
      const dx = e.touches[0].clientX - g.startX;
      const dy = e.touches[0].clientY - g.startY;
      const wrapper = e.currentTarget as HTMLElement;
      const w = wrapper.offsetWidth;
      const h = wrapper.offsetHeight;
      const maxX = window.innerWidth - w - 8;
      const maxY = window.innerHeight - h - 8;
      setPipPos({
        x: Math.max(8, Math.min(maxX, g.origX + dx)),
        y: Math.max(56, Math.min(maxY, g.origY + dy)),
      });
    }
  }, []);
  const handlePipTouchEnd = useCallback(() => {
    pipGestureRef.current.mode = null;
  }, []);

  // 모바일 PIP 미니 플레이어 — section top이 위로 빠지면 mini
  const videoSectionRef = useRef<HTMLDivElement>(null);
  const videoBoxRef = useRef<HTMLDivElement>(null);
  const [miniMode, setMiniMode] = useState(false);
  const [miniDismissed, setMiniDismissed] = useState(false);
  const miniModeRef = useRef(miniMode);
  miniModeRef.current = miniMode;
  useEffect(() => {
    const check = () => {
      if (window.innerWidth >= 1024) {
        if (miniModeRef.current) setMiniMode(false);
        return;
      }
      if (miniDismissed) {
        if (miniModeRef.current) setMiniMode(false);
        return;
      }
      const section = videoSectionRef.current;
      if (!section) return;
      const shouldMini = section.getBoundingClientRect().top < -100;
      if (shouldMini !== miniModeRef.current) setMiniMode(shouldMini);
    };
    check();
    window.addEventListener('scroll', check, { passive: true });
    window.addEventListener('resize', check);
    return () => {
      window.removeEventListener('scroll', check);
      window.removeEventListener('resize', check);
    };
  }, [miniDismissed]);

  const pauseVideo = useCallback(() => {
    if (videoRef.current && !videoRef.current.paused) videoRef.current.pause();
  }, []);

  // 블록 단위 재생: start로 이동 후 재생, end에 도달하면 자동 pause
  const playUntilRef = useRef<number | null>(null);
  const playRange = useCallback((start: number, end: number) => {
    if (!videoRef.current) return;
    playUntilRef.current = end;
    videoRef.current.currentTime = start;
    videoRef.current.play().catch(() => {});
  }, []);
  const handleTimeUpdate = useCallback((e: React.SyntheticEvent<HTMLVideoElement>) => {
    const v = e.currentTarget;
    setCurrentTime(v.currentTime);
    if (playUntilRef.current != null && v.currentTime >= playUntilRef.current) {
      v.pause();
      playUntilRef.current = null;
    }
  }, []);

  // 포커스된 상태에서 타임라인 외부 어디든 클릭 시 전체 블록 복귀
  useEffect(() => {
    if (hoverBlockIndex == null) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-timeline-area]')) return;
      if (target?.closest('[data-block-ref]')) return; // 블록 링크 클릭은 무시
      setHoverBlockIndex(null);
    };
    document.addEventListener('click', handler);
    return () => document.removeEventListener('click', handler);
  }, [hoverBlockIndex]);

  const [showScript, setShowScript] = useState(false);
  const [quota, setQuota] = useState<QuotaResponse | null>(null);
  const [showProModal, setShowProModal] = useState(false);
  const isFreePlan = quota?.plan === 'free';

  useEffect(() => {
    getQuota().then(setQuota).catch(() => {});
  }, []);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    getResult(id)
      .then((data) => {
        setRecipe(data.recipe);
        setVideoUrl(data.video_url);
        setThumbnails(data.thumbnails);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [id]);

  const seekTo = useCallback((sec: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = sec;
      videoRef.current.play();
    }
  }, []);

  // 블록 참조 클릭(data-block-ref) → 해당 블록 시작 시간으로 seekTo
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      const target = (e.target as HTMLElement)?.closest('[data-block-ref]') as HTMLElement | null;
      if (!target || !recipe) return;
      const blockNum = parseInt(target.dataset.blockRef || '', 10);
      if (isNaN(blockNum)) return;
      const block = recipe.script?.blocks?.[blockNum - 1];
      if (!block) return;
      e.stopPropagation();
      trigger('Report_Block_Link_Click', { block_index: blockNum });
      playRange(block.time_range[0], block.time_range[1]);
      setHoverBlockIndex(blockNum - 1);
    };
    document.addEventListener('click', handler);
    return () => document.removeEventListener('click', handler);
  }, [recipe, playRange]);

  const scrubTo = useCallback((sec: number) => {
    const v = videoRef.current;
    if (!v) return;
    if (!v.paused) v.pause();
    v.currentTime = sec;
    setCurrentTime(sec); // 즉시 React state 동기화 (timeupdate 지연 대비)
  }, []);

  const [proLockedFeature, setProLockedFeature] = useState<'compare' | 'guide' | null>(null);
  const [fullscreenModal, setFullscreenModal] = useState<'compare' | 'guide' | null>(null);

  const handleTabChange = useCallback(
    (tab: TabKey) => {
      // compare/guide는 풀스크린 모달로
      if (tab === 'compare' || tab === 'guide') {
        if (isFreePlan) {
          setProLockedFeature(tab);
        } else {
          setFullscreenModal(tab);
        }
        return;
      }
      setActiveTab(tab);
      trigger('Report_Tab_Btn_Click', { tab_name: tab });
      if (id) {
        supabase
          .from('user_activity_logs')
          .insert({
            action: 'tab_click',
            metadata: { tab_name: tab },
            result_id: id,
          })
          .then(() => {});
      }
    },
    [id, isFreePlan],
  );

  if (loading) {
    return <ReportSkeleton />;
  }

  if (error || !recipe) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh]">
        <p className="text-gray-500">{error || t('reportPage.notFound')}</p>
      </div>
    );
  }

  // V1 fallback: recipe without schema_version is V1
  const schemaVersion = (recipe as unknown as Record<string, unknown>).schema_version as string | undefined;
  if (!schemaVersion || (schemaVersion !== '2.0' && schemaVersion !== '3.0')) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
        <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mb-4">
          <RefreshCw className="w-7 h-7 text-gray-400" />
        </div>
        <p className="text-lg font-semibold text-gray-900 mb-2">{t('reportPage.v1Title')}</p>
        <p className="text-sm text-gray-500 mb-6 max-w-md">
          {t('reportPage.v1Desc')}
        </p>
        <button
          onClick={() => navigate('/app/analyze')}
          className="flex items-center gap-2 px-5 py-2.5 bg-gray-900 text-white text-sm font-medium rounded-xl hover:bg-gray-800 transition-colors"
        >
          <RefreshCw className="w-4 h-4" />
          {t('reportPage.reanalyze')}
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto">
      {/* Pro 잠금 안내 모달 */}
      {proLockedFeature && (
        <div className="fixed inset-0 z-[9998] flex items-center justify-center bg-black/40 backdrop-blur-sm px-4" onClick={() => setProLockedFeature(null)}>
          <div className="relative w-full max-w-[360px] bg-white rounded-2xl shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="p-8">
              {/* 아이콘 */}
              <div className="flex justify-center mb-5">
                <div className="w-14 h-14 bg-gray-900 rounded-2xl flex items-center justify-center">
                  {proLockedFeature === 'compare'
                    ? <ArrowLeftRight className="w-6 h-6 text-white" />
                    : <Pencil className="w-6 h-6 text-white" />
                  }
                </div>
              </div>

              {/* 텍스트 */}
              <div className="text-center mb-6">
                <h3 className="text-lg font-bold text-gray-900 mb-2">
                  {proLockedFeature === 'compare' ? '비교 분석' : '제작 가이드'}
                </h3>
                <p className="text-sm text-gray-500 leading-relaxed whitespace-pre-line">
                  {proLockedFeature === 'compare'
                    ? '경쟁사 영상과 나란히 비교하고\nAI가 차이점을 분석해드려요'
                    : '분석 결과를 바탕으로\n개선 포인트와 대본을 만들어드려요'
                  }
                </p>
              </div>

              {/* Pro 안내 */}
              <div className="flex items-center gap-3 px-4 py-3 bg-amber-50 rounded-xl mb-6">
                <Crown className="w-5 h-5 text-amber-500 shrink-0" />
                <p className="text-sm text-gray-700">Pro 플랜에서 이용할 수 있어요</p>
              </div>

              {/* 버튼 */}
              <button
                onClick={() => { setProLockedFeature(null); setShowProModal(true); }}
                className="w-full py-3 bg-gray-900 text-white text-sm font-semibold rounded-full hover:bg-gray-800 transition-colors"
              >
                Pro 시작하기
              </button>
              <button
                onClick={() => setProLockedFeature(null)}
                className="w-full py-3 text-sm text-gray-400 hover:text-gray-600 transition-colors"
              >
                나중에 할게요
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pro 체험 모달 */}
      {showProModal && (
        <ProTrialModal
          onClose={() => setShowProModal(false)}
          onActivated={() => { getQuota().then(setQuota).catch(() => {}); }}
        />
      )}
      {/* 영상 헤더 — 양 컬럼 위쪽 고정 */}
      {(() => {
        const identity = (recipe.product as any)?.identity;
        const name = identity?.name || (recipe.product as any)?.name || '';
        const brand = identity?.brand || (recipe.product as any)?.brand;
        const categoryKo = identity?.category_ko || '';
        const subCategoryKo = identity?.sub_category_ko;
        const platform = identity?.platform || recipe.meta?.platform || '';
        const duration = recipe.meta?.duration;
        const categoryLine = subCategoryKo ? `${categoryKo} > ${subCategoryKo}` : categoryKo;
        const rhythm = recipe.visual?.rhythm as any;
        const lang = (typeof navigator !== 'undefined' ? navigator.language : 'ko').slice(0, 2);
        const getLabelText = (v: any) => (v && typeof v === 'object' ? (v[lang] || v.ko || v.en || '') : (v || ''));
        const metricItems = rhythm
          ? [
              rhythm.total_cuts != null && { label: '총 컷 수', value: `${rhythm.total_cuts}` },
              rhythm.avg_cut_duration != null && { label: '평균 컷 길이', value: `${rhythm.avg_cut_duration.toFixed(1)}초` },
              rhythm.cut_rhythm && { label: '편집 리듬', value: getLabelText(rhythm.cut_rhythm) },
              rhythm.tempo_level && { label: '템포', value: getLabelText(rhythm.tempo_level) },
              rhythm.attention_arc && { label: '주의력 패턴', value: getLabelText(rhythm.attention_arc) },
            ].filter(Boolean) as Array<{ label: string; value: string }>
          : [];
        if (!name && !categoryLine && !platform && duration == null) return null;
        return (
          <div className="bg-white rounded-2xl border border-gray-100 p-4 mb-4">
            {name && (
              <div className="mb-1 flex items-center gap-1.5">
                <span className="text-base font-semibold text-gray-900">{name}</span>
                {brand && <span className="text-sm text-gray-400">{brand}</span>}
                {metricItems.length > 0 && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); setMetricsOpen((v) => !v); }}
                    className="relative inline-flex"
                  >
                    <Info className="w-4 h-4 text-gray-300 hover:text-gray-500 transition-colors" strokeWidth={2} />
                    {metricsOpen && (
                      <span className="absolute left-1/2 top-full mt-2 -translate-x-1/2 z-50 w-64 rounded-xl bg-gray-900 text-white p-3 shadow-xl text-left">
                        <span className="block text-[11px] text-gray-400 mb-2">영상 메트릭</span>
                        <span className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                          {metricItems.map((m) => (
                            <span key={m.label} className="block">
                              <span className="block text-[10px] text-gray-400">{m.label}</span>
                              <span className="block text-xs font-medium text-white">{m.value}</span>
                            </span>
                          ))}
                        </span>
                      </span>
                    )}
                  </button>
                )}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-gray-500">
              {categoryLine && <span>{categoryLine}</span>}
              {categoryLine && platform && <span className="text-gray-300">·</span>}
              {platform && <span>{platform}</span>}
              {duration != null && (
                <>
                  <span className="text-gray-300">·</span>
                  <span>{duration}{t('report.recipe.seconds')}</span>
                </>
              )}
            </div>
            {/* 종합 진단 요약 — 헤더 박스 안에 통합 */}
            {recipe.evaluation?.summary && (
              <p className="mt-3 pt-3 border-t border-gray-100 text-xs text-gray-500 leading-relaxed">
                {renderRichText(recipe.evaluation.summary)}
              </p>
            )}
          </div>
        );
      })()}
      <div className="lg:flex lg:gap-6">
        {/* Left column: Video — 데스크탑은 sticky, 모바일은 PIP 미니 플레이어 */}
        <div ref={videoSectionRef} className="lg:w-[340px] lg:shrink-0">
          {/* mini 모드일 때 자리 비우지 않도록 placeholder */}
          {miniMode && <div className="aspect-video w-full mb-4 rounded-2xl bg-gray-100 border border-dashed border-gray-200 flex items-center justify-center text-xs text-gray-400">📺 미니 플레이어 활성</div>}
          <div ref={videoBoxRef} className="lg:sticky lg:top-20">
            {videoUrl && (
              <div
                data-pip-wrapper
                className={`bg-black overflow-hidden transition-shadow duration-300 ${
                  miniMode
                    ? 'fixed z-40 rounded-xl shadow-2xl ring-1 ring-black/20 lg:hidden touch-none'
                    : 'mb-4 rounded-2xl'
                }`}
                style={
                  miniMode && videoAspect
                    ? {
                        width: videoAspect >= 1 ? `${9 * pipScale}rem` : 'auto',
                        height: videoAspect >= 1 ? 'auto' : `${10 * pipScale}rem`,
                        aspectRatio: String(videoAspect),
                        ...(pipPos
                          ? { left: `${pipPos.x}px`, top: `${pipPos.y}px`, right: 'auto' }
                          : { top: '3.5rem', right: '0.75rem' }),
                      }
                    : undefined
                }
                onTouchStart={miniMode ? handlePipTouchStart : undefined}
                onTouchMove={miniMode ? handlePipTouchMove : undefined}
                onTouchEnd={miniMode ? handlePipTouchEnd : undefined}
                onTouchCancel={miniMode ? handlePipTouchEnd : undefined}
              >
                {miniMode && (
                  <button
                    type="button"
                    onClick={() => setMiniDismissed(true)}
                    className="absolute top-1 right-1 z-10 w-6 h-6 rounded-full bg-black/60 text-white text-xs flex items-center justify-center hover:bg-black/80"
                    aria-label="미니 플레이어 닫기"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
                <video
                  ref={videoRef}
                  src={videoUrl}
                  controls
                  preload="auto"
                  playsInline
                  className={`w-full h-full object-contain ${miniMode ? '' : 'lg:max-h-[600px] max-h-[400px]'}`}
                  onLoadedMetadata={(e) => {
                    const v = e.currentTarget;
                    if (v.videoWidth && v.videoHeight) {
                      setVideoAspect(v.videoWidth / v.videoHeight);
                    }
                  }}
                  onTimeUpdate={handleTimeUpdate}
                  onSeeked={(e) => setCurrentTime(e.currentTarget.currentTime)}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                />
              </div>
            )}
            {recipe.script?.blocks?.length > 0 && (
              <button
                onClick={() => setShowScript(true)}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors mb-2"
              >
                <FileText className="w-4 h-4" />
                {t('reportPage.viewScript')}
              </button>
            )}
          </div>
        </div>

        {/* Right column: Tabs (shadcn) */}
        <div className="flex-1 min-w-0 lg:min-h-screen">
          <Tabs
            value={activeTab as string}
            onValueChange={(v) => handleTabChange(v as TabKey)}
            className="w-full"
          >
            <TabsList className="grid w-full grid-cols-3 mb-4">
              {TABS.map((tab) => (
                <TabsTrigger key={tab.key} value={tab.key}>
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="unified">
              <TabUnified data={recipe} />
            </TabsContent>
            <TabsContent value="analysis">
              <TabAnalysis
                data={recipe}
                seekTo={seekTo}
                scrubTo={scrubTo}
                thumbnails={thumbnails}
                currentTime={currentTime}
                hoverBlockIndex={hoverBlockIndex}
                setHoverBlockIndex={setHoverBlockIndex}
                isPlaying={isPlaying}
                pauseVideo={pauseVideo}
                playRange={playRange}
              />
            </TabsContent>
            <TabsContent value="formula">
              <TabFormula data={recipe} onSwitchToTimeline={() => setActiveTab('analysis')} />
            </TabsContent>
          </Tabs>
        </div>
      </div>

      {/* 비교 분석 / 제작 가이드 모달 — shadcn Dialog */}
      <Dialog open={!!fullscreenModal && !!id} onOpenChange={(v) => { if (!v) setFullscreenModal(null); }}>
        <DialogContent
          className="p-0 flex flex-col gap-0 max-w-none"
          style={{ width: 1600, maxWidth: '95vw', height: 1000, maxHeight: '90vh' }}
        >
          <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
            <DialogTitle className="text-base font-semibold">
              {fullscreenModal === 'compare' ? '비교 분석' : '제작 가이드'}
            </DialogTitle>
          </div>
          <div className="flex-1 overflow-y-auto p-6">
            <Suspense fallback={<ReportSkeleton />}>
              {fullscreenModal === 'compare' && id && <ComparePage embeddedBaseId={id} />}
              {fullscreenModal === 'guide' && id && <GuideReportPage embeddedResultId={id} />}
            </Suspense>
          </div>
        </DialogContent>
      </Dialog>

      {showScript && recipe.script?.blocks && (
        <ScriptModal
          blocks={recipe.script.blocks}
          onClose={() => setShowScript(false)}
          onSeek={seekTo}
        />
      )}

      {/* 플로팅 힌트 — 블록 포커스 상태일 때만 (페이드 인/아웃) */}
      {!fullscreenModal && (
        <div
          className={`fixed bottom-24 left-1/2 -translate-x-1/2 z-40 transition-all duration-300 ease-out whitespace-nowrap ${
            hoverBlockIndex != null
              ? 'opacity-100 translate-y-0 pointer-events-auto'
              : 'opacity-0 translate-y-2 pointer-events-none'
          }`}
        >
          <div className="px-4 py-2 bg-white/95 backdrop-blur border border-gray-200 rounded-full shadow-lg text-xs text-gray-500 whitespace-nowrap">
            전체 블록을 보려면 <span className="text-gray-900 font-medium">아무 곳이나 클릭</span>
          </div>
        </div>
      )}

      {/* 하단 플로팅 바 — 비교 분석 / 제작 가이드 */}
      {!fullscreenModal && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 animate-[float-up_0.5s_ease-out]">
          <div className="flex items-center flex-nowrap whitespace-nowrap gap-1 px-1.5 py-1.5 bg-gray-900 rounded-full shadow-xl shadow-black/20">
            <button
              onClick={() => handleTabChange('compare' as ExtraTab)}
              className="flex items-center gap-1.5 px-3 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-medium text-white hover:bg-white/10 rounded-full transition-colors whitespace-nowrap"
            >
              {isFreePlan && <Crown className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-400" />}
              <ArrowLeftRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              비교 분석
            </button>
            <div className="w-px h-5 bg-white/20" />
            <div className="relative group/guide">
              <button
                disabled
                aria-disabled
                className="flex items-center gap-1.5 px-3 sm:px-5 py-2 sm:py-2.5 text-xs sm:text-sm font-medium text-white/40 rounded-full cursor-not-allowed whitespace-nowrap"
              >
                <Lock className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <Pencil className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                제작 가이드
              </button>
              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-1.5 rounded-lg bg-gray-900 text-white text-xs whitespace-nowrap shadow-lg opacity-0 group-hover/guide:opacity-100 transition-opacity pointer-events-none">
                출시예정이예요!
                <span className="absolute top-full left-1/2 -translate-x-1/2 -mt-px w-2 h-2 bg-gray-900 rotate-45" />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
