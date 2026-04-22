import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from 'lucide-react';
import type { RecipeJSON } from '../../types/recipe';
import { getClaimTypeInfo } from '../../lib/recipe-utils';
import { getClaimColor } from './ui/claimColors';

const SOURCE_ICONS: Record<string, string> = {
  voice: '🎙️',
  visual: '👁️',
  subtitle: '📝',
  text: '📝',
};

interface Props {
  data: RecipeJSON;
}

export default function ClaimGroupsView({ data }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const groups = data.product.claim_groups;
  const claims = data.product.claims;

  if (!groups?.length) return null;

  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold text-gray-500 mb-2">{t('report.detail.claimGroups')}</p>
      {groups.map((g) => (
        <ClaimGroupItem key={g.group_id} group={g} claims={claims} lang={lang} t={t} />
      ))}
    </div>
  );
}

function ClaimGroupItem({
  group,
  claims,
  lang,
  t,
}: {
  group: NonNullable<RecipeJSON['product']['claim_groups']>[number];
  claims: RecipeJSON['product']['claims'];
  lang: string;
  t: (key: string) => string;
}) {
  const [open, setOpen] = useState(false);
  const claimColor = getClaimColor(group.type);
  const typeInfo = getClaimTypeInfo(group.type, lang);
  const groupClaims = (group.claim_indices ?? [])
    .map((i) => (claims ?? [])[i])
    .filter(Boolean);

  return (
    <div className="border border-gray-100 rounded-lg overflow-hidden">
      <div className="p-3">
        <div className="flex items-center gap-2 mb-1">
          <span>{claimColor.dot}</span>
          <span className="text-sm font-semibold">{group.theme}</span>
          <span className="text-xs text-gray-400">({typeInfo.label})</span>
          <span className="text-xs text-gray-500">&mdash; {group.mention_count}{t('productClaims.mentioned')}</span>
        </div>
        <p className="text-sm text-gray-700">&ldquo;{group.core_message}&rdquo;</p>
      </div>

      {groupClaims.length > 0 && (
        <>
          <button
            className="w-full flex items-center gap-1 px-3 pb-2 text-xs text-gray-400 hover:text-gray-600 transition-colors"
            onClick={() => setOpen(!open)}
          >
            <ChevronDown className={`w-3 h-3 transition-transform ${open ? 'rotate-180' : ''}`} />
            <span>{open ? t('report.detail.hideClaims') : t('report.detail.viewClaims')}</span>
          </button>

          {open && (
            <div className="px-3 pb-3 space-y-1.5 border-t border-gray-50 pt-2">
              {groupClaims.map((c, i) => (
                <div key={i} className="flex items-start gap-1.5">
                  <span className="text-xs shrink-0 mt-0.5">{SOURCE_ICONS[c.source ?? ''] || '📝'}</span>
                  <p className="text-sm text-gray-600 leading-relaxed">
                    &ldquo;{c.claim}&rdquo;
                    {c.verifiable && (
                      <span className="ml-1.5 text-[10px] text-emerald-600 font-medium">
                        ✓{t('report.detail.verifiable')}
                      </span>
                    )}
                  </p>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
