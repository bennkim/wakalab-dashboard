import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import type { RecipeJSON } from '../../types/recipe';
import { CLAIM_TYPE_INFO } from '../../lib/recipe-utils';
import { getClaimColor } from './ui/claimColors';

interface Props {
  data: RecipeJSON;
}

const TYPE_LABELS_I18N: Record<string, Record<string, string>> = {
  ko: { function: '기능', experience: '경험', composition: '구성', trust: '신뢰', value: '가치' },
  en: { function: 'Function', experience: 'Experience', composition: 'Composition', trust: 'Trust', value: 'Value' },
  ja: { function: '機能', experience: '経験', composition: '構成', trust: '信頼', value: '価値' },
};

const TYPE_COLORS: Record<string, string> = {
  function: '#3B82F6',
  experience: '#10B981',
  composition: '#8B5CF6',
  trust: '#F59E0B',
  value: '#EC4899',
};

const STRATEGY_LABELS_I18N: Record<string, Record<string, string>> = {
  ko: { experience_shift: '경험 전환', loss_aversion: '손실 회피', info_preempt: '정보 선점', social_evidence: '후기/반응', price_anchor: '가격 앵커링' },
  en: { experience_shift: 'Experience Shift', loss_aversion: 'Loss Aversion', info_preempt: 'Info Preemption', social_evidence: 'Reviews/Reactions', price_anchor: 'Price Anchoring' },
  ja: { experience_shift: '経験転換', loss_aversion: '損失回避', info_preempt: '情報先取り', social_evidence: 'レビュー/反応', price_anchor: '価格アンカリング' },
};

export default function ProductClaimsCard({ data }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const TYPE_LABELS = TYPE_LABELS_I18N[lang] || TYPE_LABELS_I18N.ko;
  const claims = data.product.claims;
  const { product_exposure_pct, product_first_appear } = data.meta;

  if (!claims?.length) return null;

  // Group by type
  const grouped = claims.reduce<Record<string, typeof claims>>((acc, c) => {
    if (!acc[c.type]) acc[c.type] = [];
    acc[c.type].push(c);
    return acc;
  }, {});

  const total = claims.length;
  const sortedTypes = Object.entries(grouped).sort((a, b) => b[1].length - a[1].length);

  // One-line interpretation (한국어만)
  const topType = sortedTypes[0];
  const topLabel = TYPE_LABELS[topType[0]] || topType[0];
  const topPct = Math.round((topType[1].length / total) * 100);
  const topCount = topType[1].length;
  const weakTypes = sortedTypes
    .filter(([, items]) => items.length <= 1)
    .map(([type]) => TYPE_LABELS[type] || type);
  const interpretation = `${topLabel} 소구 ${topPct}% (${topCount}건) — ${topLabel} 중심 구성.${
    weakTypes.length > 0 ? ` ${weakTypes.join('/')} 소구는 상대적으로 부족.` : ''
  }`;

  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-4">
      <p className="text-xl font-bold text-gray-900 mb-3">{t('productClaims.title')}</p>

      {/* Exposure stats */}
      <div className="flex gap-4 mb-4 text-sm">
        <div className="flex items-center gap-1.5">
          <span className="text-gray-400">{t('productClaims.exposureRate')}</span>
          <span className="font-medium text-gray-700">{product_exposure_pct}%</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-gray-400">{t('productClaims.firstAppear')}</span>
          <span className="font-medium text-gray-700">{product_first_appear}초</span>
        </div>
      </div>

      {/* Ratio chart — horizontal bars */}
      <div className="space-y-2 mb-3">
        {sortedTypes.map(([type, items]) => {
          const color = TYPE_COLORS[type] || '#6B7280';
          const label = TYPE_LABELS[type] || type;
          const pct = Math.round((items.length / total) * 100);
          return (
            <div key={type} className="flex items-center gap-2">
              <span className="text-xs font-medium text-gray-600 w-8 text-right">{label}</span>
              <div className="flex-1 h-6 bg-gray-50 rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full flex items-center justify-end px-2"
                  style={{ width: `${Math.max(pct, 12)}%`, backgroundColor: color }}
                >
                  <span className="text-[10px] font-bold text-white">{pct}%</span>
                </div>
              </div>
              <span className="text-[11px] text-gray-400 w-6">{items.length}건</span>
            </div>
          );
        })}
      </div>

      {/* One-line interpretation */}
      <p className="text-sm text-gray-600 bg-gray-50 rounded-lg px-3 py-2 mb-4 leading-relaxed">
        {interpretation}
      </p>

      {/* 대표 소구 — 카드화 */}
      <div className="mb-4">
        <p className="text-sm font-semibold text-gray-500 mb-2">{t('productClaims.topClaims')}</p>
        <div className="space-y-2">
          {data.product.claim_groups?.length ? (
            data.product.claim_groups.map((g) => {
              const claimColor = getClaimColor(g.type);
              const koLabel = CLAIM_TYPE_INFO[g.type]?.label || TYPE_LABELS[g.type] || g.type;
              return (
                <div key={g.group_id} className="border border-slate-200 rounded-lg p-3">
                  <div className="flex items-center gap-2 mb-1">
                    <span>{claimColor.dot}</span>
                    <span className="text-sm font-semibold">{koLabel}</span>
                    <span className="text-xs text-gray-500">&mdash; {g.mention_count}{t('productClaims.mentioned')}</span>
                  </div>
                  <p className="text-sm text-gray-700">&ldquo;{g.core_message}&rdquo;</p>
                </div>
              );
            })
          ) : (
            sortedTypes.map(([type, items]) => {
              const claimColor = getClaimColor(type);
              const label = TYPE_LABELS[type] || type;
              const representative = items[0];
              return (
                <div key={type} className="border border-slate-200 rounded-lg p-3">
                  <div className="flex items-center gap-2 mb-1">
                    <span>{claimColor.dot}</span>
                    <span className="text-sm font-semibold">{label}</span>
                    <span className="text-xs text-gray-500">&mdash; {items.length}건</span>
                  </div>
                  <p className="text-sm text-gray-700">&ldquo;{representative.claim}&rdquo;</p>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* 전체 소구 상세 — 접기 (기본 닫힘) */}
      <ClaimDetailToggle sortedTypes={sortedTypes} />
    </div>
  );
}

function ClaimDetailToggle({ sortedTypes }: { sortedTypes: [string, Array<{ claim?: string; translation?: string; strategy?: string }>][] }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <div>
      <button
        className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-600 transition-colors"
        onClick={() => setOpen(!open)}
      >
        <span>{open ? t('productClaims.hideDetail') : t('productClaims.showDetail')}</span>
      </button>
      {open && (
        <div className="mt-2 space-y-2">
          {sortedTypes.map(([type, items]) => (
            <ClaimGroup key={type} type={type} items={items} />
          ))}
        </div>
      )}
    </div>
  );
}

function ClaimGroup({ type, items }: { type: string; items: Array<{ claim?: string; translation?: string; strategy?: string }> }) {
  const [open, setOpen] = useState(true);
  const { i18n } = useTranslation();
  const lang = i18n.language;
  const TYPE_LABELS = TYPE_LABELS_I18N[lang] || TYPE_LABELS_I18N.ko;
  const STRATEGY_LABELS = STRATEGY_LABELS_I18N[lang] || STRATEGY_LABELS_I18N.ko;
  const color = TYPE_COLORS[type] || '#6B7280';
  const label = TYPE_LABELS[type] || type;

  return (
    <div className="border border-gray-100 rounded-lg overflow-hidden">
      <button
        className="w-full flex items-center justify-between px-3 py-2 hover:bg-gray-50 transition-colors"
        onClick={() => setOpen(!open)}
      >
        <div className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: color }} />
          <span className="text-sm font-medium text-gray-700">{label}</span>
          <span className="text-xs text-gray-400">{items.length}건</span>
        </div>
        <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="px-3 pb-3 space-y-1.5">
          {items.map((c, i) => (
            <div key={i}>
              <p className="text-sm text-gray-600 leading-relaxed">{c.claim}</p>
              {c.translation && (
                <div className="flex items-start gap-1.5 mt-0.5 ml-2">
                  <span className="text-xs text-gray-400 shrink-0">&rarr;</span>
                  <p className="text-xs text-gray-500 leading-relaxed">{c.translation}</p>
                  {c.strategy && (
                    <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-600 font-medium">
                      {STRATEGY_LABELS[c.strategy] || c.strategy}
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
