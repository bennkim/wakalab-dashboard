import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Plus, X, Loader2, ArrowLeftRight, Lightbulb, ChevronDown, ChevronUp,
} from 'lucide-react';
import { useCompare, logCompareEvent } from '../hooks/useCompare';
import type { VideoSlot } from '../hooks/useCompare';
import type { CompareResponse, StructureRow, MatchedGroup, CoachingItem } from '../lib/api';
import { formatTime } from '../lib/recipe-utils';
import { CLAIM_TYPE_INFO } from '../lib/recipe-utils';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Card } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import {
  CrossReportHeader,
  CrossSummaryCard,
  InsightsSection,
  StructureComparisonTable,
  AppealComparisonTable,
} from '../components/Compare';

/* ── Main Component ── */

export default function ComparePage({ embeddedBaseId }: { embeddedBaseId?: string } = {}) {
  const {
    slots, mode, setMode, targetJobId, setTargetJobId,
    showAddModal, setShowAddModal,
    libraryJobs, loadingJobs,
    comparing, report, setReport, crossReport, setCrossReport,
    error, loadingResult, progress,
    history, quotaInfo,
    allCompleted,
    openAddModal, addSlot, removeSlot, handleCompare,
    loadHistoryResult,
    navigate, t,
  } = useCompare({ embedded: !!embeddedBaseId });

  // embedded 모드: ReportPage에서 base 영상 자동 설정
  useEffect(() => {
    if (embeddedBaseId && slots.length === 0 && libraryJobs.length > 0) {
      const job = libraryJobs.find((j) => j.id === embeddedBaseId);
      if (job) {
        addSlot(job);
        setTargetJobId(embeddedBaseId);
        setMode('benchmark');
      }
    }
  }, [embeddedBaseId, libraryJobs]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Render: Loading result from URL ──
  if (loadingResult) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <div className="w-6 h-6 border-2 border-gray-200 border-t-gray-500 rounded-full animate-spin" />
        <p className="text-sm text-gray-400">{t('cross.loading_result', '크로스 분석 결과를 불러오는 중...')}</p>
      </div>
    );
  }

  // ── Render: v2 Cross Report ──

  if (crossReport) {
    return (
      <div className="max-w-5xl mx-auto">
        <button
          onClick={() => { setCrossReport(null); navigate('/app/compare', { replace: true }); }}
          className="mb-4 text-sm text-gray-500 hover:text-gray-900"
        >
          &larr; {t('compare.backToInput', '비교 입력으로 돌아가기')}
        </button>
        <div className="space-y-6">
          <CrossReportHeader data={crossReport} />
          {crossReport.summary && (crossReport.summary.headline || crossReport.summary.description) && (
            <CrossSummaryCard summary={crossReport.summary} />
          )}
          {crossReport.insights && (
            crossReport.insights.commonalities?.length > 0 || crossReport.insights.differences?.length > 0
          ) && (
            <InsightsSection insights={crossReport.insights} mode={crossReport.mode} />
          )}
          {crossReport.structure_comparison?.items?.length > 0 && (
            <StructureComparisonTable
              structureComparison={crossReport.structure_comparison}
              videos={crossReport.videos}
              mode={crossReport.mode}
              targetVideoId={crossReport.target_video_id}
            />
          )}
          {crossReport.appeal_comparison?.by_type?.length > 0 && (
            <AppealComparisonTable
              appealComparison={crossReport.appeal_comparison}
              videos={crossReport.videos}
              mode={crossReport.mode}
              targetVideoId={crossReport.target_video_id}
            />
          )}
        </div>
      </div>
    );
  }

  // ── Render: v1 Report (fallback) ──

  if (report) {
    return (
      <div className="max-w-5xl mx-auto">
        <button
          onClick={() => { setReport(null); navigate('/app/compare', { replace: true }); }}
          className="mb-4 text-sm text-gray-500 hover:text-gray-900"
        >
          &larr; {t('compare.backToInput', '비교 입력으로 돌아가기')}
        </button>
        <CompareReport
          report={report}
          slots={slots}
          onToGuide={() => {
            logCompareEvent('compare_to_guide', { scenario: report.scenario, video_ids: report.result_ids });
            if (report.base_result_id) {
              navigate(`/app/guide/${report.base_result_id}`);
            }
          }}
        />
      </div>
    );
  }

  // ── Render: Input Page ──

  return (
    <div className="max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <ArrowLeftRight className="w-5 h-5" />
            {t('cross.title')}
          </h1>
          <p className="text-sm text-gray-700 mt-1">{t('compare.subtitle', '영상 2~3개를 비교하여 구조적 차이와 소구점 전략을 분석합니다')}</p>
        </div>
        {quotaInfo && (
          <span className="text-xs text-gray-500">
            {t('compare.quota', '비교 {{used}}/{{limit}}회', { used: quotaInfo.used, limit: quotaInfo.limit })}
          </span>
        )}
      </div>

      {/* Video slots */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 mb-6">
        {slots.map((slot) => (
          <Card key={slot.jobId} padding="sm" className="relative">
            <button
              onClick={() => removeSlot(slot.jobId)}
              className="absolute -top-2 -right-2 w-6 h-6 bg-gray-900 text-white rounded-full flex items-center justify-center text-xs hover:bg-gray-700"
            >
              <X className="w-3 h-3" />
            </button>
            {slot.thumbnailUrl ? (
              <img src={slot.thumbnailUrl} alt="" className="w-full aspect-[9/16] object-contain rounded-lg mb-2 bg-black" />
            ) : (
              <div className="w-full aspect-[9/16] bg-gray-100 rounded-lg mb-2 flex items-center justify-center text-gray-300 text-2xl">
                📱
              </div>
            )}
            <p className="text-xs font-medium text-gray-900 truncate">{slot.title}</p>
            <p className="text-[10px] mt-1">
              {slot.status === 'completed' && <Badge variant="success" size="sm">✅ {t('compare.analysisComplete', '분석 완료')}</Badge>}
              {slot.status === 'processing' && <Badge variant="info" size="sm">🔄 {t('compare.analyzing', '분석 중...')}</Badge>}
              {slot.status === 'pending' && <Badge variant="warning" size="sm">⏳ {t('compare.pending', '대기 중')}</Badge>}
              {slot.status === 'failed' && <Badge variant="error" size="sm">❌ {t('compare.analysisFailed', '분석 실패')}</Badge>}
            </p>
          </Card>
        ))}

        {slots.length < 3 && (
          <button
            onClick={openAddModal}
            className="border-2 border-dashed border-gray-200 rounded-xl p-3 flex flex-col items-center justify-center gap-2 hover:border-gray-400 hover:bg-gray-50 transition-colors min-h-[140px]"
          >
            <Plus className="w-6 h-6 text-gray-400" />
            <span className="text-sm text-gray-500">{t('compare.addVideo', '영상 추가')}</span>
          </button>
        )}
      </div>

      {/* Mode selection — card UI */}
      {slots.length >= 2 && (
        <div className="mb-6">
          <p className="text-sm font-medium text-gray-700 mb-3">{t('cross.mode_select')}</p>
          <div className="space-y-3">
            {/* Pattern card — 준비 중 */}
            <div
              className="w-full text-left rounded-xl border-2 p-4 border-gray-100 bg-gray-50 opacity-60 cursor-not-allowed"
            >
              <div className="flex items-center gap-2">
                <p className="text-sm font-bold text-gray-400">🔍 {t('cross.mode_pattern')}</p>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-gray-200 text-gray-500 font-medium">{t('common.comingSoon', '준비 중')}</span>
              </div>
              <p className="text-xs text-gray-400 mt-1">{t('cross.mode_pattern_desc')}</p>
            </div>

            {/* Benchmark card */}
            <div
              className={`w-full text-left rounded-xl border-2 p-4 transition-colors ${
                mode === 'benchmark'
                  ? 'border-gray-900 bg-gray-50'
                  : 'border-gray-200 hover:border-gray-300'
              }`}
            >
              <button
                onClick={() => setMode('benchmark')}
                className="w-full text-left"
              >
                <p className="text-sm font-bold text-gray-900">📊 {t('cross.mode_benchmark')}</p>
                <p className="text-xs text-gray-500 mt-1">{t('cross.mode_benchmark_desc')}</p>
              </button>

              {mode === 'benchmark' && (
                <div className="mt-3 pt-3 border-t border-gray-200">
                  <p className="text-xs text-gray-500 mb-2">{t('cross.select_target')}</p>
                  <div className="space-y-2">
                    {slots.map((slot) => (
                      <label key={slot.jobId} className="flex items-center gap-3 cursor-pointer">
                        <input
                          type="radio"
                          name="target_video"
                          checked={targetJobId === slot.jobId}
                          onChange={() => setTargetJobId(slot.jobId)}
                          className="w-4 h-4 text-gray-900"
                        />
                        <span className="text-sm text-gray-700">{slot.title}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Error */}
      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-3 mb-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Compare button */}
      <Button
        variant="primary"
        fullWidth
        size="lg"
        onClick={handleCompare}
        disabled={!allCompleted || comparing || (mode === 'benchmark' && !targetJobId)}
        loading={comparing}
        className="!rounded-xl"
      >
        {comparing
          ? t('cross.generating')
          : t('cross.start')
        }
      </Button>

      {/* Progress */}
      {comparing && progress && (
        <div className="mt-3 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-gray-600 font-medium">{progress.label}</span>
            <span className="text-gray-400">{progress.step}/{progress.total}</span>
          </div>
          <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
            <div
              className="h-full bg-gray-900 rounded-full transition-all duration-500"
              style={{ width: `${(progress.step / progress.total) * 100}%` }}
            />
          </div>
        </div>
      )}

      {!allCompleted && slots.length >= 2 && (
        <p className="text-xs text-gray-500 text-center mt-2">
          {t('compare.waitForAnalysis', '모든 영상의 분석이 완료되어야 비교할 수 있습니다')}
        </p>
      )}

      {/* Add Video Modal */}
      <Modal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        title={t('compare.addVideo', '영상 추가')}
      >
        {/* URL 직접 입력 */}
        <p className="text-xs font-medium text-gray-500 mb-2">{t('compare.urlInput', 'URL 직접 입력')}</p>
        <form onSubmit={async (e) => {
          e.preventDefault();
          const input = (e.target as HTMLFormElement).elements.namedItem('videoUrl') as HTMLInputElement;
          const url = input.value.trim();
          if (!url) return;
          navigate(`/app/analyze?url=${encodeURIComponent(url)}&returnTo=compare`);
        }} className="flex gap-2 mb-4">
          <input name="videoUrl" type="text" placeholder={t('compare.urlPlaceholder', '영상 URL을 붙여넣어 주세요')} className="flex-1 text-sm border border-gray-200 rounded-lg px-3 py-2 text-gray-700 focus:outline-none focus:ring-2 focus:ring-gray-900/10 focus:border-gray-300" />
          <Button variant="primary" size="sm" type="submit" className="!rounded-lg">{t('analyze_page.analyze', '분석')}</Button>
        </form>

        <div className="border-t border-gray-100 pt-3 mb-3" />
        <p className="text-xs font-medium text-gray-500 mb-3">{t('compare.fromLibrary', '라이브러리에서 선택')}</p>
        {loadingJobs ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
          </div>
        ) : libraryJobs.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-8">{t('compare.noCompleted', '분석 완료된 영상이 없습니다')}</p>
        ) : (
          <div className="space-y-2">
            {libraryJobs.map((job) => {
              const alreadyAdded = slots.some((s) => s.jobId === job.id);
              return (
                <button
                  key={job.id}
                  onClick={() => !alreadyAdded && addSlot(job)}
                  disabled={alreadyAdded}
                  className={`w-full flex items-center gap-3 p-3 rounded-xl text-left transition-colors ${
                    alreadyAdded ? 'opacity-40 cursor-not-allowed bg-gray-50' : 'hover:bg-gray-50'
                  }`}
                >
                  {job.thumbnail_url ? (
                    <img src={job.thumbnail_url} alt="" className="w-16 h-10 object-cover rounded-lg bg-gray-100 shrink-0" />
                  ) : (
                    <div className="w-16 h-10 bg-gray-100 rounded-lg shrink-0 flex items-center justify-center text-gray-300">📱</div>
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900 truncate">{job.title || job.video_name}</p>
                    <p className="text-[10px] text-gray-500">{new Date(job.created_at).toLocaleDateString()}</p>
                  </div>
                  {alreadyAdded && <span className="text-[10px] text-gray-500">{t('compare.added', '추가됨')}</span>}
                </button>
              );
            })}
          </div>
        )}
      </Modal>

      {/* History — embeddedBaseId가 있으면 해당 프로젝트 관련만 */}
      {(() => {
        const filtered = embeddedBaseId
          ? history.filter((h) => h.result_ids?.includes(embeddedBaseId))
          : history;
        return filtered.length > 0 && (
        <div className="mt-8">
          <h3 className="text-sm font-medium text-gray-700 mb-3">{t('cross.history_title', '이전 비교 분석')}</h3>
          <div className="space-y-2">
            {filtered.map((h) => (
              <button
                key={h.id}
                onClick={() => embeddedBaseId ? loadHistoryResult(h.id) : navigate(`/app/compare/${h.id}`)}
                className="w-full text-left rounded-xl border border-gray-200 p-3 hover:bg-gray-50 transition-colors flex items-center justify-between"
              >
                <div>
                  <p className="text-sm text-gray-900">
                    {h.mode === 'benchmark' ? '📊 ' : '🔍 '}
                    {h.mode === 'benchmark' ? t('cross.mode_benchmark') : t('cross.mode_pattern')}
                    <span className="text-gray-400 ml-2">· {t('cross.video_count', { count: h.result_ids?.length || 0 })}</span>
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {new Date(h.created_at).toLocaleString('ko-KR', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                <span className={`text-xs px-2 py-0.5 rounded-full ${
                  h.status === 'completed' ? 'bg-green-50 text-green-600' :
                  h.status === 'failed' ? 'bg-red-50 text-red-600' :
                  'bg-yellow-50 text-yellow-600'
                }`}>
                  {h.status === 'completed' ? '✅' : h.status === 'failed' ? '❌' : '⏳'}
                </span>
              </button>
            ))}
          </div>
        </div>
        );
      })()}
    </div>
  );
}

/* ══════════════════════════════════════
   Compare Report Component (v1 — fallback)
   ══════════════════════════════════════ */

interface CompareReportProps {
  report: CompareResponse;
  slots: VideoSlot[];
  onToGuide: () => void;
}

function CompareReport({ report, slots, onToGuide }: CompareReportProps) {
  const { t } = useTranslation();
  return (
    <div className="space-y-6">
      {/* Title */}
      <Card padding="md">
        <h2 className="text-lg font-bold text-gray-900 mb-1">{t('compare.report', '비교 리포트')}</h2>
        <p className="text-sm text-gray-700">
          {report.scenario === 'A' ? t('compare.scenarioA', '시나리오 A: 기준 영상 개선') : t('compare.scenarioB', '시나리오 B: 패턴 추출')}
          {' · '}
          {t('compare.videoCount', '{{count}}개 영상', { count: report.result_ids.length })}
        </p>
      </Card>

      {/* Part 1: Structure comparison */}
      <StructureTable structure={report.structure} labels={report.video_labels} slots={slots} />

      {/* Part 2: Claim matching */}
      <ClaimMatchingSection matching={report.claim_matching} />

      {/* Part 3: AI Coaching */}
      <CoachingSection coaching={report.coaching} scenario={report.scenario} />

      {/* Bottom: Guide link */}
      {report.scenario === 'A' && report.base_result_id && (
        <Button
          variant="primary"
          fullWidth
          size="lg"
          onClick={onToGuide}
          className="!rounded-xl"
        >
          {t('compare.toGuide', '이 비교 결과를 바탕으로 제작가이드 만들기')} &rarr;
        </Button>
      )}
    </div>
  );
}

/* ── Part 1: Structure Table ── */

function StructureTable({ structure, labels, slots }: { structure: StructureRow[]; labels: string[]; slots: VideoSlot[] }) {
  const { t } = useTranslation();
  return (
    <Card padding="none" className="overflow-hidden">
      <div className="px-5 py-3 border-b border-gray-100">
        <h3 className="text-sm font-bold text-gray-900">{t('compare.part1', '파트 1: 전체 구조 비교')}</h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50">
              <th className="text-left px-4 py-3 text-sm font-medium text-gray-500 w-36">{t('compare.item', '항목')}</th>
              {labels.map((label, i) => (
                <th key={label} className="text-left px-4 py-3 text-sm text-gray-700 font-semibold">
                  {t('compare.videoLabel', '영상 {{label}}', { label })}
                  <span className="block text-xs font-normal text-gray-500 truncate max-w-[120px]">
                    {slots[i]?.title}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {structure.map((row, idx) => {
              const numericValues = row.values.filter((v): v is number => typeof v === 'number');
              const maxVal = numericValues.length > 0 ? Math.max(...numericValues) : null;

              return (
                <tr key={row.key} className={`hover:bg-gray-50 ${idx % 2 === 1 ? 'bg-[rgba(249,250,251,0.5)]' : ''}`}>
                  <td className="px-4 py-2.5 text-sm text-gray-500 font-medium">{row.label}</td>
                  {row.values.map((val, i) => {
                    const isMax = typeof val === 'number' && val === maxVal && numericValues.length > 1;
                    return (
                      <td key={i} className={`px-4 py-2.5 text-sm ${isMax ? 'text-blue-600 font-semibold' : 'text-gray-700'}`}>
                        {formatValue(val, row.key, t)}
                        {isMax && ' ★'}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function formatValue(val: unknown, key: string, t?: (key: string) => string): string {
  if (val == null) return '-';
  if (typeof val === 'boolean') return val ? 'Y' : 'N';
  if (typeof val === 'number') {
    if (key === 'duration') return `${val}${t ? t('common.seconds') : 's'}`;
    if (key === 'cut_avg_duration') return `${val}${t ? t('common.seconds') : 's'}`;
    return String(val);
  }
  if (Array.isArray(val)) return val.join(' → ');
  if (typeof val === 'object') {
    return Object.entries(val as Record<string, number>)
      .map(([k, v]) => `${k}: ${Math.round(v * 100)}%`)
      .join(', ');
  }
  return String(val);
}

/* ── Part 2: Claim Matching ── */

function ClaimMatchingSection({ matching }: { matching: CompareResponse['claim_matching'] }) {
  const { t } = useTranslation();
  const groups = matching?.matched_groups || [];
  const unique = matching?.unique_claims || [];

  return (
    <Card padding="none" className="overflow-hidden">
      <div className="px-5 py-3 border-b border-gray-100">
        <h3 className="text-sm font-bold text-gray-900">{t('compare.part2', '파트 2: 소구점별 표현 전략 비교')}</h3>
        <p className="text-xs text-gray-500 mt-0.5">{t('compare.part2Desc', '같은 주제의 소구점을 어떻게 다르게 풀었는지 비교합니다')}</p>
      </div>
      <div className="divide-y divide-gray-100">
        {groups.map((group, gi) => (
          <ClaimGroupCard key={gi} group={group} index={gi} />
        ))}
        {unique.length > 0 && (
          <div className="p-4">
            <p className="text-sm font-medium text-gray-500 mb-2">{t('compare.uniqueClaims', '고유 소구점 (한 영상에만 있는 것)')}</p>
            <div className="space-y-1.5">
              {unique.map((c, i) => (
                <div key={i} className="flex items-start gap-2 text-sm">
                  <span className="text-gray-500 font-medium shrink-0">{t('compare.videoLabel', '영상 {{label}}', { label: c.video })}</span>
                  <span className="text-gray-700">{c.claim}</span>
                  <ClaimTypeBadge type={c.type} />
                </div>
              ))}
            </div>
          </div>
        )}
        {groups.length === 0 && unique.length === 0 && (
          <p className="text-sm text-gray-500 text-center py-8">{t('compare.noClaimData', '소구점 매칭 데이터가 없습니다')}</p>
        )}
      </div>
    </Card>
  );
}

function ClaimGroupCard({ group, index }: { group: MatchedGroup; index: number }) {
  const [open, setOpen] = useState(index < 3);

  const handleToggle = () => {
    setOpen(!open);
    if (!open) {
      logCompareEvent('compare_claim_group_expand', { group_theme: group.theme });
    }
  };

  return (
    <div className="p-4">
      <button onClick={handleToggle} className="w-full flex items-center justify-between text-left">
        <div className="flex items-center gap-2">
          <Lightbulb className="w-3.5 h-3.5 text-yellow-500" />
          <span className="text-sm font-medium text-gray-900">{group.theme}</span>
          <span className="text-xs text-gray-500">{group.claims.length} videos</span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
      </button>

      {open && (
        <div className="mt-3 space-y-3">
          {group.claims.map((claim, i) => (
            <div key={i} className="bg-gray-50 rounded-lg p-3">
              <div className="flex items-center gap-2 mb-1.5">
                <span className="text-sm font-bold text-gray-700">Video {claim.video}</span>
                <ClaimTypeBadge type={claim.type} />
              </div>
              <p className="text-sm text-gray-700 mb-1">{claim.claim}</p>
              {claim.strategy && (
                <p className="text-xs text-gray-500">Strategy: {claim.strategy}</p>
              )}
              {claim.time_range && (
                <p className="text-xs text-gray-500 mt-1">
                  {formatTime(claim.time_range[0])}~{formatTime(claim.time_range[1])}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ClaimTypeBadge({ type }: { type: string }) {
  const info = CLAIM_TYPE_INFO[type];
  if (!info) return <Badge variant="default" size="sm">{type}</Badge>;
  return (
    <Badge variant="default" size="sm">
      {info.icon} {info.label}
    </Badge>
  );
}

/* ── Part 3: AI Coaching ── */

function CoachingSection({ coaching, scenario }: { coaching: CompareResponse['coaching']; scenario: string }) {
  const { t } = useTranslation();
  const items = coaching?.items || [];

  return (
    <Card padding="none" className="overflow-hidden">
      <div className="px-5 py-3 border-b border-gray-100">
        <h3 className="text-sm font-bold text-gray-900">
          {t('compare.part3', '파트 3: AI 코칭')}
          {scenario === 'A' ? ` — ${t('compare.improvement', '개선 제안')}` : ` — ${t('compare.commonPattern', '공통 패턴')}`}
        </h3>
      </div>
      <div className="p-4 space-y-4">
        {coaching?.title && (
          <p className="text-sm font-semibold text-gray-900">{coaching.title}</p>
        )}
        {items.map((item, i) => (
          <CoachingCard key={i} item={item} index={i + 1} />
        ))}
        {coaching?.pattern_summary && scenario === 'B' && (
          <div className="bg-blue-50 border border-blue-100 rounded-lg p-4">
            <p className="text-sm font-medium text-blue-800 mb-1">{t('compare.patternSummary', '공통 패턴 요약')}</p>
            <p className="text-sm text-blue-700 whitespace-pre-wrap">{coaching.pattern_summary}</p>
          </div>
        )}
        {items.length === 0 && !coaching?.pattern_summary && (
          <p className="text-sm text-gray-500 text-center py-4">{t('compare.noCoachingData', '코칭 데이터가 없습니다')}</p>
        )}
      </div>
    </Card>
  );
}

function CoachingCard({ item, index }: { item: CoachingItem; index: number }) {
  const { t } = useTranslation();
  return (
    <div className="border border-gray-100 rounded-lg p-4">
      <p className="text-sm font-semibold text-gray-900 mb-2">
        {index}. {item.topic}
      </p>
      <div className="space-y-1.5 text-sm">
        <div>
          <span className="text-gray-500 font-medium">{t('compare.current', '현재')}: </span>
          <span className="text-gray-700">{item.current}</span>
        </div>
        <div>
          <span className="text-blue-600 font-medium">{t('compare.suggestion', '제안')}: </span>
          <span className="text-gray-700">{item.suggestion}</span>
        </div>
        <div>
          <span className="text-green-600 font-medium">{t('compare.evidence', '근거')}: </span>
          <span className="text-gray-700">{item.evidence}</span>
        </div>
      </div>
    </div>
  );
}
