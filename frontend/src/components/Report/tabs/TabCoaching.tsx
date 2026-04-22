import { useNavigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { TrendingUp, Pencil } from 'lucide-react';
import type { RecipeJSON } from '../../../types/recipe';
import { formatTime, BLOCK_EVAL_COLORS, getBlockLabel, renderRichText } from '../../../lib/recipe-utils';
import HighlightBox from '../ui/HighlightBox';

interface Props {
  data: RecipeJSON;
  seekTo?: (sec: number) => void;
}

interface BlockCoachingItem {
  block_index: number;
  block_type: string;
  time_range?: number[];
  attention_avg?: number;
  verdict: string;
  assessment: string;
  suggestion?: string;
}

export default function TabCoaching({ data, seekTo }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const evaluation = data.evaluation;
  if (!evaluation) return null;

  const evalAny = evaluation as unknown as Record<string, unknown>;
  const rawCoachings = (evalAny.block_coachings ?? []) as BlockCoachingItem[];
  const legacyEvals = (evalAny.block_evaluations ?? []) as any[];

  // fallback: block_evaluations → block_coachings 변환
  const coachings: BlockCoachingItem[] = rawCoachings.length > 0 ? rawCoachings : legacyEvals.map((be: any) => ({
    block_index: be.block_index ?? 0,
    block_type: '',
    verdict: '',
    assessment: be.evaluations?.[0]?.assessment || be.evaluations?.[0]?.point || '',
    suggestion: be.evaluations?.[0]?.suggestion || '',
  }));
  const corePersuation = (evalAny.core_persuasion as string) || '';
  const strengths = evaluation?.strengths || [];
  const improvements = evaluation?.improvements || [];

  return (
    <div className="space-y-3">
      {/* ❶ 종합 진단 */}
      {(evaluation.summary || corePersuation) && (
        <div className="bg-white rounded-2xl border border-gray-100 p-4">
          <p className="text-sm font-semibold text-gray-500 mb-2">{t('report.diagnosis.summary')}</p>
          {evaluation.summary && (
            <p className="text-sm text-gray-700 leading-relaxed">{renderRichText(evaluation.summary)}</p>
          )}
          {corePersuation && (
            <p className="text-sm text-indigo-600 font-medium mt-2">{renderRichText(corePersuation)}</p>
          )}
        </div>
      )}

      {/* ❷ 블록별 맥락 코칭 — 핵심 */}
      {coachings.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 p-4">
          <p className="text-sm font-semibold text-gray-500 mb-2">{t('report.diagnosis.blockCoaching')}</p>
          <div className="space-y-2">
            {coachings.map((c, i) => (
              <div key={i} className={`border rounded-lg p-3 ${verdictStyle(c.verdict)}`}>
                <div className="flex items-center gap-2 mb-1">
                  <span>{verdictIcon(c.verdict)}</span>
                  <span className="text-xs font-bold text-gray-500">#{c.block_index}</span>
                  <span
                    className="text-xs px-2 py-0.5 rounded-full font-medium"
                    style={{
                      backgroundColor: `${BLOCK_EVAL_COLORS[c.block_type] || '#6B7280'}18`,
                      color: BLOCK_EVAL_COLORS[c.block_type] || '#6B7280',
                    }}
                  >
                    {getBlockLabel(c.block_type, lang)}
                  </span>
                  {c.time_range && seekTo && (
                    <button
                      className="text-xs text-indigo-500 hover:underline"
                      onClick={() => seekTo(c.time_range![0])}
                    >
                      ▶ {formatTime(c.time_range[0])}~{formatTime(c.time_range[1])}
                    </button>
                  )}
                  {(c.attention_avg ?? 0) > 0 && (
                    <span className="text-xs text-gray-400">⚡ {t('report.visualEnergy', '에너지')} {c.attention_avg}</span>
                  )}
                </div>
                <p className="text-sm text-gray-700">{renderRichText(c.assessment)}</p>
                {c.suggestion && (
                  <p className="text-xs text-blue-600 mt-1">{renderRichText(c.suggestion)}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ❸ 잘한 점 */}
      {strengths.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 p-4">
          <p className="text-sm font-semibold text-gray-500 mb-2">{t('report.diagnosis.strengths')}</p>
          <HighlightBox variant="positive">
            <div className="space-y-2">
              {strengths.map((s, i) => (
                <div key={i} className="flex items-start gap-2">
                  <TrendingUp className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-sm text-gray-800 leading-relaxed">{renderRichText(s.fact)}</p>
                    <p className="text-sm text-gray-500 leading-relaxed">{renderRichText(s.comment)}</p>
                  </div>
                </div>
              ))}
            </div>
          </HighlightBox>
        </div>
      )}

      {/* ❹ 개선 포인트 */}
      {improvements.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-100 p-4">
          <p className="text-sm font-semibold text-gray-500 mb-2">{t('report.diagnosis.improvements')}</p>
          <HighlightBox variant="danger">
            <div className="space-y-3">
              {improvements.map((imp, i) => (
                <div key={i}>
                  <p className="text-sm font-medium text-gray-800">
                    {i + 1}. {renderRichText(imp.fact)}
                  </p>
                  <p className="text-sm text-gray-600 leading-relaxed mt-0.5">{renderRichText(imp.comment)}</p>
                  <p className="text-sm text-blue-700 mt-0.5 leading-relaxed">{renderRichText(imp.suggestion || "")}</p>
                </div>
              ))}
            </div>
          </HighlightBox>
        </div>
      )}

      {/* ❺ 제작가이드 버튼 */}
      <div className="flex justify-end">
        <button
          onClick={() => navigate(`/app/guide/${id}`)}
          className="flex items-center gap-1.5 px-4 py-1.5 bg-gray-900 text-white rounded-full text-sm font-medium hover:bg-gray-800 transition-colors"
        >
          <Pencil className="w-3.5 h-3.5" />
          {t('report.production_guide')}
        </button>
      </div>
    </div>
  );
}

function verdictStyle(verdict: string): string {
  switch (verdict) {
    case 'good': return 'border-green-200 bg-green-50';
    case 'warning': return 'border-amber-200 bg-amber-50';
    case 'needs_work': return 'border-red-200 bg-red-50';
    default: return 'border-gray-100';
  }
}

function verdictIcon(verdict: string): string {
  switch (verdict) {
    case 'good': return '\u2705';
    case 'warning': return '\u26A0\uFE0F';
    case 'needs_work': return '\uD83D\uDD34';
    default: return '\uD83D\uDCCB';
  }
}
