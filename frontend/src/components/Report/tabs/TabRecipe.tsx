import { useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';
import type { RecipeJSON } from '../../../types/recipe';
import {
  getBlockLabel,
  getStyleLabel,
  getDynamicsLevel,
  getHookStrengthLabel,
  renderRichText,
} from '../../../lib/recipe-utils';
import PositioningCard from '../PositioningCard';
import AppealPointsCard from '../AppealPointsCard';

interface Props {
  data: RecipeJSON;
}

/* ── ⓘ Tooltip ─────────────────────── */

interface TooltipDef {
  title: string;
  description: string;
  ranges?: { label: string; color: string; text: string }[];
}

function getMetricTooltips(t: (key: string) => string): Record<string, TooltipDef> {
  return {
    hook: {
      title: t('report.tooltip_hook_title'),
      description: t('report.tooltip_hook_desc'),
      ranges: [
        { label: t('report.tooltip_hook_strong'), color: 'text-emerald-600', text: t('report.tooltip_hook_strong_text') },
        { label: t('report.tooltip_hook_moderate'), color: 'text-gray-500', text: t('report.tooltip_hook_moderate_text') },
        { label: t('report.tooltip_hook_weak'), color: 'text-red-500', text: t('report.tooltip_hook_weak_text') },
      ],
    },
    dynamics: {
      title: t('report.tooltip_dynamics_title'),
      description: t('report.tooltip_dynamics_desc'),
      ranges: [
        { label: t('report.tooltip_dynamics_high'), color: 'text-emerald-600', text: t('report.tooltip_dynamics_high_text') },
        { label: t('report.tooltip_dynamics_mid'), color: 'text-gray-500', text: t('report.tooltip_dynamics_mid_text') },
        { label: t('report.tooltip_dynamics_low'), color: 'text-red-500', text: t('report.tooltip_dynamics_low_text') },
      ],
    },
    blocks: {
      title: t('report.tooltip_blocks_title'),
      description: t('report.tooltip_blocks_desc'),
    },
    exposure: {
      title: t('report.tooltip_exposure_title'),
      description: t('report.tooltip_exposure_desc'),
      ranges: [
        { label: t('report.tooltip_exposure_high'), color: 'text-emerald-600', text: t('report.tooltip_exposure_high_text') },
        { label: t('report.tooltip_exposure_mid'), color: 'text-gray-500', text: t('report.tooltip_exposure_mid_text') },
        { label: t('report.tooltip_exposure_low'), color: 'text-red-500', text: t('report.tooltip_exposure_low_text') },
      ],
    },
    human: {
      title: t('report.tooltip_human_title'),
      description: t('report.tooltip_human_desc'),
    },
  };
}

function MetricCard({ label, value, sub, color, tooltipKey, activeTooltip, onTooltipToggle }: {
  label: string;
  value: string;
  sub?: string;
  color: 'green' | 'red' | 'gray';
  tooltipKey: string;
  activeTooltip: string | null;
  onTooltipToggle: (key: string) => void;
}) {
  const { t } = useTranslation();
  const colorMap = {
    green: 'bg-emerald-50 border-emerald-200',
    red: 'bg-red-50 border-red-200',
    gray: 'bg-gray-50 border-gray-200',
  };
  const textMap = {
    green: 'text-emerald-700',
    red: 'text-red-700',
    gray: 'text-gray-700',
  };
  const tooltips = getMetricTooltips(t);
  const def = tooltips[tooltipKey];

  return (
    <div className={`relative flex-1 min-w-[90px] rounded-xl border px-3 py-2 ${colorMap[color]}`}>
      <p className="text-[10px] text-gray-400 mb-0.5 flex items-center gap-1">
        {label}
        {def && (
          <button
            onClick={() => onTooltipToggle(tooltipKey)}
            className="text-gray-400 hover:text-indigo-500 transition-colors"
          >
            <Info className="w-3 h-3" />
          </button>
        )}
      </p>
      <p className={`text-sm font-bold ${textMap[color]}`}>{value}</p>
      {sub && <p className="text-[10px] text-gray-400">{sub}</p>}
      {activeTooltip === tooltipKey && def && (
        <div className="absolute z-50 top-full left-0 mt-1 w-64 bg-white border border-gray-200 rounded-xl shadow-lg p-3 text-xs text-gray-600 leading-relaxed">
          <p className="font-semibold text-gray-800 mb-1">{def.title}</p>
          <p className="mb-2">{def.description}</p>
          {def.ranges && (
            <div className="space-y-1">
              {def.ranges.map((r) => (
                <p key={r.label}><span className={`font-medium ${r.color}`}>{r.label}</span> {r.text}</p>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Style summary ────────────────────── */

function generateStyleSummary(distribution: Record<string, number>, lang: string): string {
  const sorted = Object.entries(distribution)
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1]);

  if (sorted.length === 0) return '';

  const topLabel = getStyleLabel(sorted[0][0], lang);
  const topPct = Math.round(sorted[0][1] * 100);

  if (lang === 'ja') {
    if (sorted.length === 1) {
      return `この動画は${topLabel}スタイル（${topPct}%）で構成されています。`;
    }
    const secondLabel = getStyleLabel(sorted[1][0], lang);
    const secondPct = Math.round(sorted[1][1] * 100);
    return `この動画の${topPct}%は${topLabel}で構成されており、${secondLabel}（${secondPct}%）も活用しています。`;
  }

  if (lang === 'en') {
    if (sorted.length === 1) {
      return `This video is composed of ${topLabel} style (${topPct}%).`;
    }
    const secondLabel = getStyleLabel(sorted[1][0], lang);
    const secondPct = Math.round(sorted[1][1] * 100);
    return `${topPct}% of this video uses ${topLabel}, combined with ${secondLabel} (${secondPct}%).`;
  }

  // ko (default)
  if (sorted.length === 1) {
    return `이 영상은 ${topLabel} 스타일(${topPct}%)로 구성되어 있습니다.`;
  }
  const secondLabel = getStyleLabel(sorted[1][0], lang);
  const secondPct = Math.round(sorted[1][1] * 100);
  return `이 영상의 ${topPct}%는 ${topLabel}으로 구성되어 있으며, ${secondLabel}(${secondPct}%)을 함께 활용하고 있습니다.`;
}

/* ── Main ─────────────────────────────── */

export default function TabRecipe({ data }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;

  const { identity, product, meta, visual, evaluation, engagement } = data;

  // ── Tooltip state
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);
  const handleTooltipToggle = useCallback((key: string) => {
    setActiveTooltip(prev => prev === key ? null : key);
  }, []);

  // ── ❶ Header data
  const name = identity?.name || product?.name || '';
  const brand = identity?.brand || product?.brand;
  const categoryKo = identity?.category_ko || '';
  const subCategoryKo = identity?.sub_category_ko;
  const platform = identity?.platform || meta?.platform || '';
  const duration = meta?.duration;
  const targetAudience = identity?.target_audience || meta?.target_audience || '';

  const categoryLine = subCategoryKo ? `${categoryKo} > ${subCategoryKo}` : categoryKo;

  // ── ❸ Structure flow
  const flowOrder = (data.script as any)?.flow_order || [];
  const blockRoles = flowOrder.length > 0
    ? flowOrder
    : (data.script?.blocks || []).map((b: any) => b.block || b.summary || '').filter(Boolean);

  // ── ❻ Metrics
  const hookStrength = (engagement as any)?.retention_analysis?.hook_strength || 'unknown';
  const hookLabel = getHookStrengthLabel(hookStrength, lang);
  const hookColor = hookStrength === 'strong' ? 'green' as const : hookStrength === 'weak' ? 'red' as const : 'gray' as const;

  const dynamicsAvg = visual?.rhythm?.attention_curve?.avg ?? 0;
  const dynamicsInfo = getDynamicsLevel(dynamicsAvg, lang);
  const dynamicsColor = dynamicsAvg >= 50 ? 'green' as const : dynamicsAvg < 30 ? 'red' as const : 'gray' as const;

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
  const humanColor = hasFace ? 'green' as const : 'gray' as const;

  const humanSubParts: string[] = [];
  if (faceType) {
    const typeMap: Record<string, string> = { presenter: t('report.recipe.faceTypePresenter'), model: t('report.recipe.faceTypeModel'), narrator: t('report.recipe.faceTypeNarrator') };
    if (typeMap[faceType]) humanSubParts.push(typeMap[faceType]);
  }
  if (faceExposure) {
    const expMap: Record<string, string> = { full: t('report.recipe.faceExposureFull'), partial: t('report.recipe.faceExposurePartial') };
    if (expMap[faceExposure]) humanSubParts.push(expMap[faceExposure]);
  }
  const humanSub = humanSubParts.length > 0 ? humanSubParts.join(' · ') : undefined;

  return (
    <div className="space-y-4">
      {/* ❶ 영상 헤더 */}
      <div className="bg-white rounded-2xl border border-gray-100 p-4">
        <div className="mb-1">
          <span className="text-base font-semibold text-gray-900">{name}</span>
          {brand && <span className="text-sm text-gray-400 ml-2">{brand}</span>}
        </div>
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
        {targetAudience && (
          <p className="mt-2 text-xs text-blue-600 bg-blue-50 inline-block px-2 py-0.5 rounded-full">
            🎯 {targetAudience}
          </p>
        )}
      </div>

      {/* ❶-② 콘텐츠 포지셔닝 */}
      {evaluation?.positioning && (
        <PositioningCard data={data} />
      )}

      {/* ❷ 핵심 공식 */}
      {evaluation?.core_persuasion && (
        <div className="text-sm text-gray-700 bg-gray-50 rounded-xl p-4">{renderRichText(evaluation.core_persuasion)}</div>
      )}

      {/* ❸ 영상 구조 공식 */}
      {(blockRoles.length > 0 || (data.style?.distribution && Object.keys(data.style.distribution).length > 0)) && (
        <div className="bg-white rounded-2xl border border-gray-100 p-4">
          <p className="text-base font-semibold text-gray-900 mb-3">
            🏗️ {t('report.recipe.videoStructure')}
          </p>

          {/* Structure flow */}
          {blockRoles.length > 0 && (
            <div className="mb-4">
              <p className="text-xs text-gray-500 mb-1.5">{t('report.recipe.structureFlow')}</p>
              <div className="flex flex-wrap items-center gap-y-1 text-sm">
                {blockRoles.map((block: any, i: number) => (
                  <span key={i} className="flex items-center">
                    {i > 0 && <span className="mx-1 text-gray-300">→</span>}
                    <span
                      className="text-xs font-medium px-2 py-0.5 rounded-full"
                      style={{
                        backgroundColor: '#6B728018',
                        color: '#6B7280',
                      }}
                    >
                      {getBlockLabel(block, lang)}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Style distribution */}
          {data.style?.distribution && Object.keys(data.style.distribution).length > 0 && (
            <div>
              <p className="text-xs text-gray-500 mb-1.5">{t('report.recipe.styleComposition')}</p>
              {generateStyleSummary(data.style.distribution, lang) && (
                <p className="text-sm text-gray-600 mt-2">
                  {generateStyleSummary(data.style.distribution, lang)}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* ❹ 소구 포인트 */}
      <AppealPointsCard data={data} />

      {/* ❺ 훅 공식 */}

      {/* ❻ 핵심 메트릭 4카드 */}
      <div>
        <p className="text-base font-semibold text-gray-900 mb-2">📊 {t('report.recipe.keyMetrics')}</p>
        <div className="flex gap-2 flex-wrap">
          <MetricCard
            label={t('videoSummary.hookStrength')}
            value={hookLabel}
            color={hookColor}
            tooltipKey="hook"
            activeTooltip={activeTooltip}
            onTooltipToggle={handleTooltipToggle}
          />
          <MetricCard
            label={t('videoSummary.dynamics')}
            value={String(dynamicsAvg)}
            sub={dynamicsInfo.label}
            color={dynamicsColor}
            tooltipKey="dynamics"
            activeTooltip={activeTooltip}
            onTooltipToggle={handleTooltipToggle}
          />
          <MetricCard
            label={t('videoSummary.blockCount')}
            value={`${blockCount}`}
            color="gray"
            tooltipKey="blocks"
            activeTooltip={activeTooltip}
            onTooltipToggle={handleTooltipToggle}
          />
          <MetricCard
            label={t('videoSummary.exposureRate')}
            value={`${exposurePct}%`}
            color={exposureColor}
            tooltipKey="exposure"
            activeTooltip={activeTooltip}
            onTooltipToggle={handleTooltipToggle}
          />
          <MetricCard
            label={t('report.recipe.humanLabel')}
            value={humanLabel}
            sub={humanSub}
            color={humanColor}
            tooltipKey="human"
            activeTooltip={activeTooltip}
            onTooltipToggle={handleTooltipToggle}
          />
        </div>
      </div>
    </div>
  );
}
