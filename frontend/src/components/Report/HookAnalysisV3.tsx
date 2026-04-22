import { useTranslation } from 'react-i18next';
import type { RecipeJSON } from '../../types/recipe';
import { renderRichText } from '../../lib/recipe-utils';

interface Props {
  data: RecipeJSON;
}

const SCRIPT_HOOK_KEYS = [
  'pain_trigger', 'belief_break', 'specific_number', 'provocative',
  'curiosity_gap', 'authority_intro', 'target_callout', 'story_open', 'result_first',
];

const VISUAL_HOOK_KEYS = [
  'face_closeup', 'text_first', 'product_reveal', 'action_start',
  'before_after', 'scene_change', 'static_talk', 'pattern_break',
];

function Fact({ label, value }: { label: string; value: string | number | boolean }) {
  const display = typeof value === 'boolean' ? (value ? 'Y' : 'N') : String(value);
  return (
    <div className="flex items-center justify-between py-1">
      <span className="text-xs text-gray-400">{label}</span>
      <span className={`text-xs font-medium ${typeof value === 'boolean' ? (value ? 'text-gray-900' : 'text-gray-300') : 'text-gray-700'}`}>{display}</span>
    </div>
  );
}

export default function HookAnalysisV3({ data }: Props) {
  const { t } = useTranslation();
  const hook = data.hook_analysis;
  if (!hook) return null;

  const getScriptLabel = (key: string) =>
    SCRIPT_HOOK_KEYS.includes(key) ? t(`hookAnalysis.scriptHookTypes.${key}`) : key;
  const getVisualLabel = (key: string) =>
    VISUAL_HOOK_KEYS.includes(key) ? t(`hookAnalysis.visualHookTypes.${key}`) : key;

  return (
    <div className="space-y-3">
      {/* 유형 태그 */}
      <div className="flex flex-wrap gap-2">
        {hook.script_hook_type && (
          <span className="text-xs font-medium px-2.5 py-1 rounded-lg bg-gray-50 text-gray-700 border border-gray-100">
            {t('hookAnalysis.scriptLabel')}: {getScriptLabel(hook.script_hook_type)}
          </span>
        )}
        {hook.visual_hook_type && (
          <span className="text-xs font-medium px-2.5 py-1 rounded-lg bg-gray-50 text-gray-700 border border-gray-100">
            {t('hookAnalysis.visualLabel')}: {getVisualLabel(hook.visual_hook_type)}
          </span>
        )}
        {hook.hook_end_sec != null && (
          <span className="text-xs font-medium px-2.5 py-1 rounded-lg bg-gray-50 text-gray-500 border border-gray-100">
            0 – {hook.hook_end_sec}s
          </span>
        )}
      </div>

      {/* 요약 */}
      {hook.hook_summary && (
        <p className="text-sm text-gray-700 leading-relaxed">{renderRichText(hook.hook_summary)}</p>
      )}
      {hook.hook_promise && (
        <p className="text-sm text-gray-500 leading-relaxed">{t('hookAnalysis.promise')}: {renderRichText(hook.hook_promise)}</p>
      )}
      {hook.weakness && (
        <p className="text-sm text-amber-600 leading-relaxed">{t('hookAnalysis.weakness')}: {renderRichText(hook.weakness)}</p>
      )}

      {/* 첫 3초 팩트 — 미니멀 그리드 */}
      <div className="rounded-xl bg-gray-50/80 border border-gray-100/60 p-3 grid grid-cols-2 sm:grid-cols-3 gap-x-4 divide-y divide-gray-100/60 [&>*:nth-child(-n+3)]:border-t-0 [&>*:nth-child(-n+2)]:border-t-0">
        <Fact label={t('hookAnalysis.person')} value={!!hook.has_person_at_0s} />
        <Fact label={t('hookAnalysis.product')} value={!!hook.has_product_at_0s} />
        <Fact label={t('hookAnalysis.subtitle')} value={!!hook.has_text_at_0s} />
        <Fact label={t('hookAnalysis.sceneCuts')} value={hook.scene_cuts_in_first_3s ?? 0} />
        <Fact label={t('hookAnalysis.energy')} value={hook.first_3s_visual_energy_avg?.toFixed(1) ?? '-'} />
        <Fact label={t('hookAnalysis.vsOverall')} value={`×${hook.first_3s_vs_overall_ratio?.toFixed(2) ?? '-'}`} />
      </div>
    </div>
  );
}
