import { useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';
import type { RecipeJSON } from '../../../types/recipe';
import { getStyleLabel, renderRichText } from '../../../lib/recipe-utils';
import HookAnalysisV3 from '../HookAnalysisV3';
import { ReportSection, ReportSectionEmpty } from '../ui/ReportSection';
import { InfoCard, KV, Highlight, Stat } from '../ui/Primitives';

interface Props {
  data: RecipeJSON;
  onSwitchToTimeline?: () => void;
}

/* ── Metric card (with tooltip) ──────── */

function MetricCard({ label, value, color, tooltipKey, activeTooltip, onTooltipToggle }: {
  label: string;
  value: string;
  color: 'green' | 'red' | 'gray';
  tooltipKey?: string;
  activeTooltip: string | null;
  onTooltipToggle: (key: string) => void;
}) {
  const { t } = useTranslation();
  const textMap = { green: 'text-emerald-600', red: 'text-red-500', gray: 'text-gray-900' };

  const tooltips: Record<string, { title: string; description: string; ranges?: { label: string; color: string; text: string }[] }> = {
    exposure: {
      title: t('report.tooltip_exposure_title'),
      description: t('report.tooltip_exposure_desc'),
      ranges: [
        { label: t('report.tooltip_exposure_high'), color: 'text-emerald-600', text: t('report.tooltip_exposure_high_text') },
        { label: t('report.tooltip_exposure_mid'), color: 'text-gray-500', text: t('report.tooltip_exposure_mid_text') },
        { label: t('report.tooltip_exposure_low'), color: 'text-red-500', text: t('report.tooltip_exposure_low_text') },
      ],
    },
  };
  const def = tooltipKey ? tooltips[tooltipKey] : undefined;

  return (
    <div className="relative flex-1 min-w-[100px] rounded-xl bg-gray-50/80 border border-gray-100/60 px-3.5 py-2.5">
      <p className="text-xs text-gray-400 mb-0.5 flex items-center gap-1">
        {label}
        {def && tooltipKey && (
          <button onClick={() => onTooltipToggle(tooltipKey)} className="text-gray-300 hover:text-gray-500 transition-colors p-0.5">
            <Info className="w-3.5 h-3.5" />
          </button>
        )}
      </p>
      <p className={`text-lg font-semibold tabular-nums ${textMap[color]}`}>{value}</p>
      {tooltipKey && activeTooltip === tooltipKey && def && (
        <div className="absolute z-50 top-full left-0 mt-1 w-64 bg-white border border-gray-200 rounded-xl shadow-lg p-3 text-xs text-gray-600 leading-relaxed">
          <p className="font-semibold text-gray-800 mb-1">{def.title}</p>
          <p className="mb-2">{def.description}</p>
          {def.ranges?.map((r) => (
            <p key={r.label}><span className={`font-medium ${r.color}`}>{r.label}</span> {r.text}</p>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Style summary ────────────────────── */

function generateStyleSummary(distribution: Record<string, number>, lang: string): string {
  const sorted = Object.entries(distribution).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  if (sorted.length === 0) return '';
  const topLabel = getStyleLabel(sorted[0][0], lang);
  const topPct = Math.round(sorted[0][1] * 100);
  if (lang === 'ja') {
    if (sorted.length === 1) return `この動画は${topLabel}スタイル（${topPct}%）で構成されています。`;
    return `この動画の${topPct}%は${topLabel}で構成されており、${getStyleLabel(sorted[1][0], lang)}（${Math.round(sorted[1][1] * 100)}%）も活用しています。`;
  }
  if (lang === 'en') {
    if (sorted.length === 1) return `This video is composed of ${topLabel} style (${topPct}%).`;
    return `${topPct}% of this video uses ${topLabel}, combined with ${getStyleLabel(sorted[1][0], lang)} (${Math.round(sorted[1][1] * 100)}%).`;
  }
  if (sorted.length === 1) return `이 영상은 ${topLabel} 스타일(${topPct}%)로 구성되어 있습니다.`;
  return `이 영상의 ${topPct}%는 ${topLabel}으로 구성되어 있으며, ${getStyleLabel(sorted[1][0], lang)}(${Math.round(sorted[1][1] * 100)}%)을 함께 활용하고 있습니다.`;
}

/* ── Main ─────────────────────────────── */

export default function TabFormula({ data }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { meta, evaluation } = data;

  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);
  const handleTooltipToggle = useCallback((key: string) => {
    setActiveTooltip(prev => prev === key ? null : key);
  }, []);

  const totalCuts = data.visual?.rhythm?.total_cuts ?? 0;
  const avgCutDuration = data.visual?.rhythm?.avg_cut_duration ?? 0;
  const productFirstAppear = data.meta?.product_first_appear ?? 0;
  const blockCount = data.script?.blocks?.length || 0;
  const exposurePct = meta?.product_exposure_pct ?? 0;
  const exposureColor = exposurePct >= 80 ? 'green' as const : exposurePct < 50 ? 'red' as const : 'gray' as const;

  const hp = meta?.human_presence;
  const hasFace = hp && typeof hp === 'object' ? hp.has_face : !!hp;
  const faceExposurePct = hp && typeof hp === 'object' ? (hp.face_exposure_pct ?? 0) : 0;
  const faceType = hp && typeof hp === 'object' ? hp.type : null;
  const faceExposure = hp && typeof hp === 'object' ? hp.face_exposure : null;
  const humanLabel = hasFace
    ? (faceExposurePct > 0 ? `${faceExposurePct}%` : t('report.recipe.humanPresent'))
    : t('report.recipe.humanAbsent');
  const humanSubParts: string[] = [];
  if (faceType) {
    const typeMap: Record<string, string> = { presenter: t('report.recipe.faceTypePresenter'), model: t('report.recipe.faceTypeModel'), narrator: t('report.recipe.faceTypeNarrator') };
    if (typeMap[faceType]) humanSubParts.push(typeMap[faceType]);
  }
  if (faceExposure) {
    const expMap: Record<string, string> = { full: t('report.recipe.faceExposureFull'), partial: t('report.recipe.faceExposurePartial') };
    if (expMap[faceExposure]) humanSubParts.push(expMap[faceExposure]);
  }

  const positioning = (evaluation as any)?.positioning;
  const purchaseReasons = (data.product as any)?.purchase_reasons;

  return (
    <div className="report-content space-y-4 pb-28 lg:pb-4">

      {/* ━━ 타겟 ━━ */}
      <ReportSection title="타겟" subtitle="이 영상은 누구를 위해 만들어졌는가" dashed={!data.audience}>
        {data.audience ? (
          <div className="space-y-3">
            {/* 핵심 타겟 + 프로필 */}
            <Highlight accent="violet" text={data.audience.primary_target} />
            {(data.audience.age_range.length === 2 || data.audience.pain_points.length > 0) && (
              <InfoCard className="space-y-1.5">
                {data.audience.age_range.length === 2 && (
                  <KV label="연령/성별">
                    {data.audience.age_range[0]}~{data.audience.age_range[1]}세
                    {data.audience.gender && data.audience.gender !== 'all' && ` · ${data.audience.gender === 'female' ? '여성' : '남성'}`}
                  </KV>
                )}
                {data.audience.pain_points.length > 0 && (
                  <KV label="고민">{data.audience.pain_points.join(', ')}</KV>
                )}
              </InfoCard>
            )}

            {/* 2×2 그리드 카드 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {data.audience.interests.length > 0 && (
                <InfoCard>
                  <p className="text-xs font-semibold text-indigo-600 mb-2">주요 관심사</p>
                  <p className="text-sm text-gray-700 leading-relaxed">{data.audience.interests.join(', ')}</p>
                </InfoCard>
              )}
              {data.audience.effective_keywords?.length > 0 && (
                <InfoCard>
                  <p className="text-xs font-semibold text-indigo-600 mb-2">효과적인 키워드</p>
                  <p className="text-sm text-gray-700 leading-relaxed">{data.audience.effective_keywords.join(', ')}</p>
                </InfoCard>
              )}
              {data.audience.purchase_triggers.length > 0 && (
                <InfoCard>
                  <p className="text-xs font-semibold text-indigo-600 mb-2">구매 결정 요인</p>
                  <p className="text-sm text-gray-700 leading-relaxed">{data.audience.purchase_triggers.join(', ')}</p>
                </InfoCard>
              )}
              {data.audience.bounce_factors?.length > 0 && (
                <InfoCard>
                  <p className="text-xs font-semibold text-indigo-600 mb-2">이탈 요인</p>
                  <p className="text-sm text-gray-700 leading-relaxed">{data.audience.bounce_factors.join(', ')}</p>
                </InfoCard>
              )}
            </div>

            {/* 플랫폼 적합도 — InfoCard 안 */}
            {(data.audience.content_summary || (data.audience as any).platform_fit) && (
              <InfoCard>
                <p className="text-xs font-medium text-gray-400 mb-1">콘텐츠 한줄평</p>
                <p className="text-sm text-gray-700 leading-relaxed">{renderRichText(data.audience.content_summary || (data.audience as any).platform_fit)}</p>
              </InfoCard>
            )}

            {/* 추론 근거 */}
            {data.audience.evidence.length > 0 && (
              <InfoCard className="space-y-1">
                <p className="text-xs font-medium text-gray-400 mb-1">추론 근거</p>
                {data.audience.evidence.map((e, i) => (
                  <p key={i} className="text-xs text-gray-500 leading-relaxed">→ {renderRichText(e)}</p>
                ))}
              </InfoCard>
            )}
          </div>
        ) : (
          <ReportSectionEmpty />
        )}
      </ReportSection>

      {/* ━━ 셀링 포인트 ━━ */}
      <ReportSection title="셀링 포인트" subtitle="무엇을, 어떻게 차별화해서 팔고 있는가">
        <div className="space-y-3">
          {data.product?.core_selling_point ? (
            <Highlight text={data.product.core_selling_point} />
          ) : (
            <ReportSectionEmpty message="핵심 약속 데이터 없음" />
          )}
          {(positioning?.unique_angle || positioning?.why_it_works) && (
            <InfoCard className="space-y-2">
              {positioning?.unique_angle && <KV label="차별화 각도">{renderRichText(positioning.unique_angle)}</KV>}
              {positioning?.why_it_works && <KV label="왜 효과적">{renderRichText(positioning.why_it_works)}</KV>}
            </InfoCard>
          )}
        </div>
      </ReportSection>

      {/* ━━ 구매 이유 ━━ */}
      <ReportSection title="소구점" subtitle="이 영상이 어필하는 핵심 포인트" dashed={!(purchaseReasons?.length > 0)}>
        {purchaseReasons?.length > 0 ? (
          <InfoCard>
            <ul className="space-y-1.5">
              {purchaseReasons.map((r: any, i: number) => (
                <li key={i} className="text-sm text-gray-700 flex gap-2">
                  <span className="text-gray-300 shrink-0 mt-1 text-[8px]">●</span>
                  <span>{renderRichText(typeof r === 'string' ? r : r.reason || r.text || JSON.stringify(r))}</span>
                </li>
              ))}
            </ul>
          </InfoCard>
        ) : (
          <ReportSectionEmpty />
        )}
      </ReportSection>

      {/* ━━ 메시지 & 훅 ━━ */}
      <ReportSection title="메시지 & 훅" subtitle="첫 인상과 핵심 메시지">
        <div className="space-y-3">
          <InfoCard>
            <HookAnalysisV3 data={data} />
          </InfoCard>
          {evaluation?.core_persuasion && (
            <InfoCard>
              <p className="text-xs font-medium text-gray-400 mb-1">설득 전략</p>
              <p className="text-sm text-gray-700 leading-relaxed">{renderRichText(evaluation.core_persuasion)}</p>
            </InfoCard>
          )}
        </div>
      </ReportSection>

      {/* ━━ 연출 ━━ */}
      <ReportSection title="연출" subtitle="톤 · 스타일 · 인물 활용">
        <InfoCard className="space-y-2">
          {(() => {
            const s = data.style?.distribution ? generateStyleSummary(data.style.distribution, lang) : null;
            return s ? <KV label="스타일">{s}</KV> : null;
          })()}
          <KV label="인물 활용">
            <span className={`font-semibold ${hasFace ? 'text-gray-900' : 'text-gray-400'}`}>{humanLabel}</span>
            {humanSubParts.length > 0 && <span className="text-gray-400 ml-2 text-xs">{humanSubParts.join(' · ')}</span>}
          </KV>
        </InfoCard>
      </ReportSection>

      {/* ━━ 정량 지표 ━━ */}
      <ReportSection title="정량 지표" subtitle="편집 페이스 · 브랜딩 효율">
        <div className="space-y-4">
          {/* 편집 수치 — Stat 배지 */}
          <div className="flex items-center justify-around py-3 rounded-xl bg-gray-50/80 border border-gray-100/60">
            <Stat label="총 컷" value={`${totalCuts}`} />
            <div className="w-px h-8 bg-gray-200/60" />
            <Stat label="평균 컷" value={`${avgCutDuration}s`} />
            <div className="w-px h-8 bg-gray-200/60" />
            <Stat label="블록 수" value={`${blockCount}`} />
          </div>

          {/* 브랜딩 효율 */}
          <div className="flex gap-2 flex-wrap">
            <MetricCard label="제품 첫 등장" value={`${productFirstAppear.toFixed(1)}s`} color="gray" activeTooltip={activeTooltip} onTooltipToggle={handleTooltipToggle} />
            <MetricCard label="제품 노출률" value={`${exposurePct}%`} color={exposureColor} tooltipKey="exposure" activeTooltip={activeTooltip} onTooltipToggle={handleTooltipToggle} />
          </div>
        </div>
      </ReportSection>
    </div>
  );
}
