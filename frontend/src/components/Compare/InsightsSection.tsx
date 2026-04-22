import { useTranslation } from 'react-i18next';
import type { CrossInsights, InsightItem } from '../../lib/api';
import { Card } from '../ui/Card';

interface Props {
  insights: CrossInsights;
  mode: 'pattern' | 'benchmark';
}

export function InsightsSection({ insights, mode }: Props) {
  const { t } = useTranslation();

  const mainItems = mode === 'pattern' ? insights.commonalities : insights.differences;
  const subItems = mode === 'pattern' ? insights.differences : insights.commonalities;

  const mainTitle = mode === 'pattern' ? t('cross.common_patterns') : t('cross.improvement_points');
  const mainIcon = mode === 'pattern' ? '🟢' : '🔴';
  const subTitle = mode === 'pattern' ? t('cross.ref_differences') : t('cross.keep_strengths');
  const subIcon = mode === 'pattern' ? '📌' : '🟢';

  return (
    <Card padding="none" className="overflow-hidden">
      {mainItems.length > 0 && (
        <>
          <div className="px-5 py-3 border-b border-gray-100">
            <h3 className="text-sm font-bold text-gray-900">{mainIcon} {mainTitle}</h3>
          </div>
          <div className="p-4 space-y-3">
            {mainItems.map((item, i) => (
              <InsightCard key={i} item={item} index={i + 1} />
            ))}
          </div>
        </>
      )}

      {subItems.length > 0 && (
        <>
          <div className="px-5 py-3 border-b border-gray-100 border-t">
            <h3 className="text-sm font-bold text-gray-900">{subIcon} {subTitle}</h3>
          </div>
          <div className="p-4 space-y-3">
            {subItems.map((item, i) => (
              <InsightCard key={i} item={item} index={i + 1} />
            ))}
          </div>
        </>
      )}

      {mainItems.length === 0 && subItems.length === 0 && (
        <div className="p-8 text-center text-sm text-gray-500">
          {t('cross.no_data')}
        </div>
      )}
    </Card>
  );
}

function InsightCard({ item, index }: { item: InsightItem; index: number }) {
  const { t } = useTranslation();
  const categoryLabel = t(`cross.category.${item.category}`, item.category);

  return (
    <div className="border border-gray-100 rounded-xl p-4">
      <p className="text-sm font-semibold text-gray-900 mb-2">
        {index}. {item.title}
      </p>
      <div className="space-y-1.5 text-sm">
        <div>
          <span className="text-gray-500 font-medium">{t('cross.finding')}: </span>
          <span className="text-gray-700">{item.finding}</span>
        </div>
        <div>
          <span className="text-blue-600 font-medium">{t('cross.implication')}: </span>
          <span className="text-gray-700">{item.implication}</span>
        </div>
        <div>
          <span className="text-green-600 font-medium">{t('cross.evidence')}: </span>
          <span className="text-gray-700">{item.evidence}</span>
        </div>
      </div>
      <div className="flex justify-end mt-2">
        <span className="text-[10px] text-gray-400 bg-gray-50 rounded px-2 py-0.5">
          🏷️ {categoryLabel}
        </span>
      </div>
    </div>
  );
}
