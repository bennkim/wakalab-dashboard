import { useTranslation } from 'react-i18next';
import type { RecipeJSON } from '../../types/recipe';

interface Props {
  data: RecipeJSON;
}

export default function PositioningCard({ data }: Props) {
  const { t } = useTranslation();
  const positioning = data.evaluation?.positioning;
  if (!positioning) return null;

  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-4">
      <p className="text-base font-semibold text-gray-900 mb-3">{t('positioning.title')}</p>

      <div className="space-y-3">
        <InfoRow label={t('positioning.angle')} value={positioning.unique_angle as string} />
        <InfoRow label={t('positioning.format')} value={positioning.storytelling_format as string} />
        <InfoRow label={t('positioning.whyItWorks')} value={positioning.why_it_works as string} />

        {/* Contrast structure */}
        {!!positioning.contrast && (
          <div className="bg-gray-50 rounded-xl p-3 space-y-2">
            <p className="text-xs text-gray-500 font-medium">{t('positioning.contrastStructure')}</p>
            <div className="space-y-1.5">
              <div className="flex items-start gap-2">
                <span className="text-xs text-gray-500 font-medium shrink-0 mt-0.5 w-16">{t('positioning.commonPerception')}</span>
                <p className="text-sm text-gray-700 leading-relaxed">
                  {(positioning.contrast as any).common_belief}
                </p>
              </div>
              <div className="flex items-start gap-2">
                <span className="text-xs text-blue-500 font-medium shrink-0 mt-0.5 w-16">{t('positioning.counterView')}</span>
                <p className="text-sm text-gray-800 leading-relaxed font-medium">
                  {(positioning.contrast as any).contrarian_reality}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-gray-500 font-medium mb-0.5">{label}</p>
      <p className="text-sm text-gray-700 leading-relaxed">{value}</p>
    </div>
  );
}
