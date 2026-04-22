import { useEffect, useMemo, useRef, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Info } from 'lucide-react';
import type { RecipeJSON } from '../../types/recipe';
import { STYLE_LABELS, CLAIM_TYPE_INFO, renderRichText } from '../../lib/recipe-utils';
import InfoCard from './ui/InfoCard';
import HighlightBox from './ui/HighlightBox';
import ClaimTag from './ui/ClaimTag';
import { getClaimColor } from './ui/claimColors';

interface Props {
  data: RecipeJSON;
  onTabChange?: (tab: string) => void;
}

/* ── ⓘ 툴팁 (바깥 클릭 시 닫힘) ─────────── */

interface TooltipDef {
  title: string;
  subtitle?: string;
  description: string;
  ranges?: { label: string; color: string; text: string }[];
  note?: string;
}

function getMetricTooltips(t: (key: string) => string): Record<string, TooltipDef> {
  return {
    hook: {
      title: t('report.tooltip_hook_title'),
      subtitle: t('report.tooltip_subtitle'),
      description: t('report.tooltip_hook_desc'),
      ranges: [
        { label: t('report.tooltip_hook_strong'), color: 'text-emerald-600', text: t('report.tooltip_hook_strong_text') },
        { label: t('report.tooltip_hook_moderate'), color: 'text-gray-500', text: t('report.tooltip_hook_moderate_text') },
        { label: t('report.tooltip_hook_weak'), color: 'text-red-500', text: t('report.tooltip_hook_weak_text') },
      ],
      note: t('report.tooltip_hook_note'),
    },
    dynamics: {
      title: t('report.tooltip_dynamics_title'),
      subtitle: t('report.tooltip_subtitle'),
      description: t('report.tooltip_dynamics_desc'),
      ranges: [
        { label: t('report.tooltip_dynamics_high'), color: 'text-emerald-600', text: t('report.tooltip_dynamics_high_text') },
        { label: t('report.tooltip_dynamics_mid'), color: 'text-gray-500', text: t('report.tooltip_dynamics_mid_text') },
        { label: t('report.tooltip_dynamics_low'), color: 'text-red-500', text: t('report.tooltip_dynamics_low_text') },
      ],
      note: t('report.tooltip_dynamics_note'),
    },
    claims: {
      title: t('report.tooltip_claims_title'),
      subtitle: t('report.tooltip_subtitle'),
      description: t('report.tooltip_claims_desc'),
      ranges: [
        { label: t('report.tooltip_claims_value'), color: 'text-emerald-600', text: t('report.tooltip_claims_value_text') },
        { label: t('report.tooltip_claims_experience'), color: 'text-blue-600', text: t('report.tooltip_claims_experience_text') },
        { label: t('report.tooltip_claims_function'), color: 'text-orange-600', text: t('report.tooltip_claims_function_text') },
      ],
    },
    blocks: {
      title: t('report.tooltip_blocks_title'),
      subtitle: t('report.tooltip_subtitle'),
      description: t('report.tooltip_blocks_desc'),
      ranges: [
        { label: t('report.tooltip_blocks_low'), color: 'text-emerald-600', text: t('report.tooltip_blocks_low_text') },
        { label: t('report.tooltip_blocks_mid'), color: 'text-gray-500', text: t('report.tooltip_blocks_mid_text') },
        { label: t('report.tooltip_blocks_high'), color: 'text-red-500', text: t('report.tooltip_blocks_high_text') },
      ],
    },
    exposure: {
      title: t('report.tooltip_exposure_title'),
      subtitle: t('report.tooltip_subtitle'),
      description: t('report.tooltip_exposure_desc'),
      ranges: [
        { label: t('report.tooltip_exposure_high'), color: 'text-emerald-600', text: t('report.tooltip_exposure_high_text') },
        { label: t('report.tooltip_exposure_mid'), color: 'text-gray-500', text: t('report.tooltip_exposure_mid_text') },
        { label: t('report.tooltip_exposure_low'), color: 'text-red-500', text: t('report.tooltip_exposure_low_text') },
      ],
      note: t('report.tooltip_exposure_note'),
    },
  };
}

function MetricTooltip({ def, onClose }: { def: TooltipDef; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [onClose]);

  return (
    <div ref={ref} className="absolute z-50 top-full left-0 mt-1 w-64 bg-white border border-gray-200 rounded-xl shadow-lg p-3 text-xs text-gray-600 leading-relaxed">
      <p className="font-semibold text-gray-800 mb-1">{def.title}</p>
      {def.subtitle && <p className="text-[11px] text-gray-400 mb-2">{def.subtitle}</p>}
      <p className="mb-2">{def.description}</p>
      {def.ranges && (
        <div className="space-y-1 mb-2">
          {def.ranges.map((r) => (
            <p key={r.label}><span className={`font-medium ${r.color}`}>{r.label}</span> {r.text}</p>
          ))}
        </div>
      )}
      {def.note && <p className="text-[10px] text-gray-400">{def.note}</p>}
    </div>
  );
}

/* ── 핵심 수치 카드 ──────────────────────── */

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
        <MetricTooltip def={def} onClose={() => onTooltipToggle('')} />
      )}
    </div>
  );
}

/* ── Main ────────────────────────────────── */

export default function VideoSummaryCard({ data, onTabChange }: Props) {
  const { t } = useTranslation();
  const { identity, product, meta, visual, evaluation } = data;
  const stylePrimary = visual.style_primary;

  // ── ⓘ 툴팁 상태 (한 번에 하나만)
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);
  const handleTooltipToggle = useCallback((key: string) => {
    setActiveTooltip(prev => prev === key ? null : key);
  }, []);

  // ── 핵심 수치 계산
  const hookStrength = (data.engagement as any)?.retention_analysis?.hook_strength || 'unknown';
  const hookLabel = hookStrength === 'strong' ? t('videoSummary.strong') : hookStrength === 'medium' || hookStrength === 'moderate' ? t('videoSummary.moderate') : hookStrength === 'weak' ? t('videoSummary.weak') : hookStrength;
  const hookColor = hookStrength === 'strong' ? 'green' as const : hookStrength === 'weak' ? 'red' as const : 'gray' as const;

  const dynamicsAvg = visual.rhythm?.attention_curve?.avg ?? 0;
  const dynamicsInfo = { label: '', color: 'gray' as const };
  const dynamicsColor = dynamicsAvg >= 50 ? 'green' as const : dynamicsAvg < 30 ? 'red' as const : 'gray' as const;

  // 소구 Top
  const claims = product.claims || [];
  const claimTypeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const c of claims) {
      counts[c.type] = (counts[c.type] || 0) + 1;
    }
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [claims]);


  const blockCount = data.script?.blocks?.length || 0;
  const exposurePct = meta.product_exposure_pct;
  const exposureColor = exposurePct >= 80 ? 'green' as const : exposurePct < 50 ? 'red' as const : 'gray' as const;

  // ── 인물 등장
  const hp = meta.human_presence;
  const humanPresence = hp && typeof hp === 'object' ? hp.has_face : !!hp;
  const humanLabel = humanPresence ? t('videoSummary.hasFace') : t('videoSummary.noFace');

  // ── 포지셔닝 요약
  const positioning = evaluation?.positioning;
  const positioningSummary = positioning
    ? [positioning.unique_angle, (positioning.contrast as any)?.contrarian_reality].filter(Boolean).join(' ')
    : null;

  // ── 제품 구매이유: claim_groups 우선, 없으면 유형별 대표
  const purchaseReasons = useMemo(() => {
    // P7.5 그룹핑 결과가 있으면 우선 사용
    if (product.purchase_reasons?.length) {
      return product.purchase_reasons.map((reason, i) => {
        const rawType = product.claim_groups?.[i]?.type || '';
        return {
          type: rawType,
          label: CLAIM_TYPE_INFO[rawType]?.label || '',
          claim: reason,
        };
      });
    }
    // Fallback: 유형별 대표
    if (!claims.length) return [];
    const grouped: Record<string, string> = {};
    for (const c of claims) {
      if (!grouped[c.type]) grouped[c.type] = c.claim || '';
    }
    return Object.entries(grouped).map(([type, claim]) => ({
      type,
      label: CLAIM_TYPE_INFO[type]?.label || type,
      claim,
    }));
  }, [claims, product]);

  // ── 구조 흐름 (한국어) — flow_order 또는 blocks에서 추출
  const flowOrder = (data.script as any)?.flow_order || [];
  const blockRoles = flowOrder.length > 0
    ? flowOrder
    : (data.script?.blocks || []).map((b) => (b as any).block || b.summary || "").filter(Boolean);
  const structureFlowItems = blockRoles
    .map((block: string) => block);

  // ── 기본 스펙
  const specs = [
    { label: '인물', value: humanLabel },
    { label: t('videoSummary.duration'), value: `${meta.duration}${t('common.seconds')}` },
    { label: '플랫폼', value: meta.platform },
    { label: '주스타일', value: (stylePrimary ? STYLE_LABELS[stylePrimary] : null) || stylePrimary },
    { label: '컷수', value: `${visual.rhythm?.total_cuts ?? 0}컷` },
  ];

  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-4">
      <p className="text-sm font-semibold text-gray-900 mb-3">{t('videoSummary.title')}</p>

      {/* Identity */}
      <div className="flex flex-wrap items-center gap-2 mb-2">
        <span className="text-base font-medium text-gray-900">{product.name}</span>
        {product.brand && (
          <span className="text-sm text-gray-400">{product.brand}</span>
        )}
        {product.category_ko && (
          <span className="text-xs px-2 py-0.5 bg-gray-100 text-gray-500 rounded-full">
            {product.category_ko}
          </span>
        )}
        {identity.target_audience && (
          <span className="text-xs px-2 py-0.5 bg-blue-50 text-blue-600 rounded-full">
            {identity.target_audience}
          </span>
        )}
      </div>

      {/* ── 핵심 수치 카드 4개 */}
      <div className="flex gap-2 mb-3 flex-wrap">
        <MetricCard label={t('videoSummary.hookStrength')} value={hookLabel} color={hookColor} tooltipKey="hook" activeTooltip={activeTooltip} onTooltipToggle={handleTooltipToggle} />
        <MetricCard label={t('videoSummary.dynamics')} value={String(dynamicsAvg)} sub={dynamicsInfo.label} color={dynamicsColor} tooltipKey="dynamics" activeTooltip={activeTooltip} onTooltipToggle={handleTooltipToggle} />
        <MetricCard label={t('videoSummary.blockCount')} value={`${blockCount}`} color="gray" tooltipKey="blocks" activeTooltip={activeTooltip} onTooltipToggle={handleTooltipToggle} />
        <MetricCard label={t('videoSummary.exposureRate')} value={`${exposurePct}%`} color={exposureColor} tooltipKey="exposure" activeTooltip={activeTooltip} onTooltipToggle={handleTooltipToggle} />
      </div>

      {/* Basic specs — caption */}
      <p className="text-xs text-gray-500 mb-3">
        {specs.map((s) => `${s.label} ${s.value}`).join(' · ')}
      </p>

      {/* ── 콘텐츠 포지셔닝 */}
      {positioningSummary && (
        <div className="mb-4">
          <p className="text-xs font-bold text-gray-700 mb-1.5 pb-1 border-b border-gray-100">📌 {t('videoSummary.positioning')}</p>
          <p className="text-sm text-gray-700 leading-relaxed">{positioningSummary}</p>
        </div>
      )}

      {/* ── 제품을 사야 하는 이유 */}
      {purchaseReasons.length > 0 && (
        <InfoCard className="mb-4">
          <h2 className="text-base font-semibold mb-3">🛒 {t('videoSummary.purchaseReasons')}</h2>
          {purchaseReasons.map(({ type, claim }) => {
            const claimColor = getClaimColor(type);
            const pct = claimTypeCounts.find(([t]) => t === type)?.[1]
              ? Math.round(((claimTypeCounts.find(([t]) => t === type)?.[1] ?? 0) / claims.length) * 100)
              : 0;
            return (
              <div key={type} className="mb-3">
                <div className="flex items-center gap-2 mb-1">
                  <ClaimTag type={type} />
                  <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className={`h-full ${claimColor.barBg} rounded-full`} style={{ width: `${Math.max(pct, 5)}%` }} />
                  </div>
                  {pct > 0 && <span className="text-xs font-medium text-gray-600">{pct}%</span>}
                </div>
                <p className="text-sm text-gray-700 ml-1">• {claim}</p>
              </div>
            );
          })}
          {(product.core_selling_point || evaluation?.core_persuasion) && (
            <HighlightBox variant="positive">
              <p className="text-sm font-medium">&rarr; {t('videoSummary.corePersuasion')}: &ldquo;{product.core_selling_point || evaluation?.core_persuasion}&rdquo;</p>
            </HighlightBox>
          )}
        </InfoCard>
      )}

      {/* ── 구조 흐름 */}
      {structureFlowItems.length > 0 && (
        <div className="mb-4">
          <p className="text-xs font-bold text-gray-700 mb-1.5 pb-1 border-b border-gray-100">🔗 {t('videoSummary.structureFlow')}</p>
          <div className="flex flex-wrap items-center gap-y-1 text-sm text-gray-600">
            {structureFlowItems.map((item: any, i: number) => (
              <span key={i} className="flex items-center">
                {i > 0 && <span className="mx-1 text-gray-300">→</span>}
                <span>{item}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* 핵심 코칭 */}
      {evaluation?.summary && (
        <HighlightBox variant="warning">
          <p className="text-xs font-medium text-gray-500 mb-1">💡 {t('videoSummary.coreCoaching')}</p>
          <p className="text-sm text-gray-700 leading-relaxed">
            {renderRichText(evaluation.summary)}
          </p>
          {onTabChange && (
            <button
              onClick={() => onTabChange('coaching')}
              className="mt-1.5 text-xs text-indigo-500 hover:text-indigo-700 font-medium transition-colors"
            >
              &rarr; {t('videoSummary.seeCoachingTab')}
            </button>
          )}
        </HighlightBox>
      )}
    </div>
  );
}
