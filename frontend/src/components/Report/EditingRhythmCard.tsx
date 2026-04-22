import { useTranslation } from 'react-i18next';
import type { RecipeJSON } from '../../types/recipe';
import { getLabel } from '../../lib/recipe-utils';

interface Props {
  data: RecipeJSON;
}

export default function EditingRhythmCard({ data }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const rhythm = data.visual?.rhythm;
  const distribution = data.style?.distribution;

  return (
    <div className="space-y-4">
      {/* Metric grid */}
      <div className="grid grid-cols-2 gap-3">
        <MetricItem
          label={t('report.detail.totalCuts')}
          value={rhythm?.total_cuts != null ? `${rhythm.total_cuts}` : '—'}
        />
        <MetricItem
          label={t('report.detail.avgCutDuration')}
          value={rhythm?.avg_cut_duration != null ? `${rhythm.avg_cut_duration.toFixed(1)}${t('report.recipe.seconds')}` : '—'}
        />
        <MetricItem
          label={t('report.detail.cutRhythm')}
          value={rhythm?.cut_rhythm ? getLabel(rhythm.cut_rhythm, lang) : '—'}
        />
        <MetricItem
          label={t('report.detail.tempoLevel')}
          value={rhythm?.tempo_level ? getLabel(rhythm.tempo_level, lang) : '—'}
        />
        <MetricItem
          label={t('report.detail.attentionArc')}
          value={rhythm?.attention_arc ? getLabel(rhythm.attention_arc, lang) : '—'}
          span2
        />
      </div>

      {/* Style distribution */}
      {distribution && Object.keys(distribution).length > 0 && (
        <div>
          <p className="text-xs font-medium text-gray-500 mb-2">{t('report.detail.styleDistribution')}</p>
        </div>
      )}
    </div>
  );
}

function MetricItem({ label, value, span2 }: { label: string; value: string; span2?: boolean }) {
  return (
    <div className={`bg-gray-50 rounded-lg px-3 py-2 ${span2 ? 'col-span-2' : ''}`}>
      <p className="text-[11px] text-gray-400 mb-0.5">{label}</p>
      <p className="text-sm font-medium text-gray-700">{value}</p>
    </div>
  );
}
