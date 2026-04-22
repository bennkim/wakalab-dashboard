import { useTranslation } from 'react-i18next';
import type { CrossSummary } from '../../lib/api';
import { Card } from '../ui/Card';

interface Props {
  summary: CrossSummary;
}

export function CrossSummaryCard({ summary }: Props) {
  const { t } = useTranslation();

  if (!summary.headline) return null;

  return (
    <Card padding="none" className="overflow-hidden">
      <div className="px-5 py-3 border-b border-gray-100">
        <h3 className="text-sm font-bold text-gray-900">💡 {t('cross.summary_title')}</h3>
      </div>
      <div className="p-5">
        <div className="bg-gradient-to-br from-blue-50 to-indigo-50 border border-blue-100 rounded-xl p-5 mb-3">
          <p className="text-base font-bold text-gray-900 leading-relaxed">
            "{summary.headline}"
          </p>
        </div>
        {summary.description && (
          <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
            {summary.description}
          </p>
        )}
      </div>
    </Card>
  );
}
