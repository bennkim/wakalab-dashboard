import { useTranslation } from 'react-i18next';
import type { RecipeJSON, ChecklistItem } from '../../types/recipe';
import { CheckCircle2, XCircle, Lightbulb, TrendingUp } from 'lucide-react';
import { renderRichText } from '../../lib/recipe-utils';

interface Props {
  data: RecipeJSON;
}

const CATEGORY_ORDER = ['hook', 'body', 'cta', 'overall'] as const;

export default function EvaluationSection({ data }: Props) {
  const { t } = useTranslation();

  const CATEGORY_LABELS: Record<string, string> = {
    hook: t('role.hook'),
    body: t('role.body'),
    cta: t('role.cta'),
    overall: t('evaluation.overall'),
  };
  const evaluation = data.evaluation;
  if (!evaluation) return null;

  // Group checklist by category
  const grouped = new Map<string, ChecklistItem[]>();
  for (const item of (evaluation as any)?.checklist) {
    const list = grouped.get(item.category) || [];
    list.push(item);
    grouped.set(item.category, list);
  }

  const passedCount = ((evaluation as any)?.checklist || []).filter((c: any) => c.passed).length;
  const totalCount = ((evaluation as any)?.checklist || []).length;

  return (
    <div className="space-y-6">
      {/* Summary */}
      <div className="bg-white rounded-2xl border border-gray-100 p-5">
        <p className="text-base font-semibold text-gray-900 leading-relaxed">
          {renderRichText(evaluation.summary)}
        </p>
      </div>

      {/* Checklist */}
      <div className="bg-white rounded-2xl border border-gray-100 p-5">
        <div className="flex items-center justify-between mb-4">
          <p className="text-sm font-semibold text-gray-900">{t('(evaluation as any)?.checklist')}</p>
          <span className="text-xs text-gray-400">
            {passedCount}/{totalCount} {t('evaluation.passed')}
          </span>
        </div>
        <div className="space-y-4">
          {CATEGORY_ORDER.map((cat) => {
            const items = grouped.get(cat);
            if (!items?.length) return null;
            return (
              <div key={cat}>
                <p className="text-xs font-medium text-gray-500 mb-2">
                  {CATEGORY_LABELS[cat] || cat}
                </p>
                <div className="space-y-1.5">
                  {items.map((item, i) => (
                    <div key={i} className="flex items-start gap-2">
                      {item.passed ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <span className="text-base text-gray-800 leading-loose">{item.item}</span>
                        <p className="text-sm text-gray-400 mt-0.5 leading-relaxed">{item.evidence}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Strengths & Improvements */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Strengths */}
        {evaluation.strengths.length > 0 && (
          <div className="bg-white rounded-2xl border border-gray-100 p-5">
            <div className="flex items-center gap-2 mb-3">
              <TrendingUp className="w-4 h-4 text-emerald-500" />
              <p className="text-sm font-semibold text-gray-900">{t('evaluation.strengths')}</p>
            </div>
            <div className="space-y-3">
              {evaluation.strengths.map((s, i) => (
                <div key={i}>
                  <p className="text-base text-gray-800 leading-loose">{renderRichText(s.fact)}</p>
                  <p className="text-sm text-gray-500 mt-0.5 leading-relaxed">{renderRichText(s.comment)}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Improvements */}
        {evaluation.improvements.length > 0 && (
          <div className="bg-white rounded-2xl border border-gray-100 p-5">
            <div className="flex items-center gap-2 mb-3">
              <Lightbulb className="w-4 h-4 text-amber-500" />
              <p className="text-sm font-semibold text-gray-900">{t('evaluation.improvements')}</p>
            </div>
            <div className="space-y-3">
              {evaluation.improvements.map((imp, i) => (
                <div key={i}>
                  <p className="text-base text-gray-800 leading-loose">{renderRichText(imp.fact)}</p>
                  <p className="text-sm text-gray-500 mt-0.5 leading-relaxed">{renderRichText(imp.comment)}</p>
                  <p className="text-sm text-gray-500 mt-1 leading-relaxed">→ {renderRichText(imp.suggestion)}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
