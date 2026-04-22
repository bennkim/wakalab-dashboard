import { useTranslation } from 'react-i18next';
import type { RecipeJSON } from '../../types/recipe';
import type { ProductClaim, ScriptBlock } from '../../types/recipe';
import { getClaimTypeInfo } from '../../lib/recipe-utils';

interface Props {
  data: RecipeJSON;
}

const STRATEGY_LABELS: Record<string, Record<string, string>> = {
  ko: {
    experience_shift: '경험 전환',
    loss_aversion: '손실 회피',
    info_preempt: '정보 선점',
    social_evidence: '사회적 증거',
    price_anchor: '가격 앵커링',
  },
  en: {
    experience_shift: 'Experience Shift',
    loss_aversion: 'Loss Aversion',
    info_preempt: 'Info Preemption',
    social_evidence: 'Social Evidence',
    price_anchor: 'Price Anchoring',
  },
  ja: {
    experience_shift: '経験転換',
    loss_aversion: '損失回避',
    info_preempt: '情報先取り',
    social_evidence: '社会的証拠',
    price_anchor: '価格アンカリング',
  },
};

function getStrategyLabel(strategy: string | undefined | null, type: string, lang: string): string {
  if (strategy) {
    return STRATEGY_LABELS[lang]?.[strategy] ?? STRATEGY_LABELS.en?.[strategy] ?? strategy.replace(/_/g, ' ');
  }
  return getClaimTypeInfo(type, lang).label || '-';
}

function findScriptQuote(claim: ProductClaim, blocks: ScriptBlock[]): string | null {
  if (!claim.time_range || !blocks?.length) return null;
  const [claimStart, claimEnd] = claim.time_range;
  for (const block of blocks) {
    const [blockStart, blockEnd] = block.time_range;
    // 시간 범위 겹침 체크
    if (claimStart < blockEnd && claimEnd > blockStart) {
      // (block as any)?.utterances가 있으면 더 정확한 매칭
      if ((block as any)?.utterances?.length) {
        const matched = ((block as any)?.utterances || []).filter((u: any) =>
          u.time_range[0] < claimEnd && u.time_range[1] > claimStart
        );
        if (matched.length > 0) {
          return matched.map((u: any) => u.text).join(' ');
        }
      }
      return block.text;
    }
  }
  return null;
}

export default function AppealPointsCard({ data }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language?.substring(0, 2) || 'ko';
  const claims = data.product?.claims || [];
  const blocks = data.script?.blocks || [];

  if (claims.length === 0) return null;

  return (
    <div>
      <p className="text-xs text-gray-500 mb-2">🎯 {t('appealPoints.title')}</p>

      {claims.map((claim, i) => {
        const strategyLabel = getStrategyLabel(claim.strategy, claim.type, lang);
        const scriptQuote = findScriptQuote(claim, blocks);

        return (
          <div key={i} className="border-b border-gray-50 last:border-0 py-3">
            {/* 전략 태그 + 설명 */}
            <div className="flex items-start gap-2 mb-1.5">
              <span className="shrink-0 text-xs font-medium px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-600">
                {strategyLabel}
              </span>
              <p className="text-sm text-gray-700">{claim.claim}</p>
            </div>

            {/* 대본 인용 */}
            {scriptQuote && (
              <div className="ml-0 mt-1.5 pl-3 border-l-2 border-indigo-100">
                <p className="text-xs text-gray-500 mb-0.5">📝 {t('appealPoints.scriptQuote')}</p>
                <p className="text-sm text-gray-600 italic">&ldquo;{scriptQuote}&rdquo;</p>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
