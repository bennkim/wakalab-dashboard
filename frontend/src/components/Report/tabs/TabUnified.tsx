import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { RecipeJSON } from '../../../types/recipe';
import {
  getStyleLabel,
  getBlockLabel,
  formatAppealType,
  BLOCK_EVAL_COLORS,
  renderRichText,
} from '../../../lib/recipe-utils';
import { ReportSection } from '../ui/ReportSection';
import { InfoCard, KV, Stat, Label, Prose } from '../ui/Primitives';

interface Props {
  data: RecipeJSON;
}

/* ── Main ────────────────────────────── */

export default function TabUnified({ data }: Props) {
  const { i18n } = useTranslation();
  const lang = i18n.language;
  const { meta, evaluation, audience } = data;

  const blocks = data.script?.blocks || [];
  const blockAnalyses = ((data.product as any)?.block_analyses || []) as any[];
  const strengths = evaluation?.strengths || [];
  const improvements = evaluation?.improvements || [];
  const coachings = (evaluation as any)?.block_coachings || [];
  const positioning = (evaluation as any)?.positioning;
  const exposurePct = meta?.product_exposure_pct ?? 0;
  const duration = meta?.duration ?? 0;
  const totalCuts = data.visual?.rhythm?.total_cuts ?? 0;
  const avgCut = data.visual?.rhythm?.avg_cut_duration ?? 0;
  const productFirst = data.meta?.product_first_appear ?? 0;
  const hookAnalysis = data.hook_analysis;

  const appealSummary = useMemo(() => {
    const counts: Record<string, number> = {};
    blockAnalyses.forEach((ba: any) => {
      (ba.claims || []).forEach((c: any) => {
        const t = c.type || c.appeal_direction || 'other';
        counts[t] = (counts[t] || 0) + 1;
      });
    });
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([type, count]) => ({ type, label: formatAppealType(type), count }));
  }, [blockAnalyses]);

  const styleTop = useMemo(() => {
    if (!data.style?.distribution) return null;
    return Object.entries(data.style.distribution)
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([k, v]) => `${getStyleLabel(k, lang)} ${Math.round(v * 100)}%`)
      .join(', ');
  }, [data.style, lang]);

  // ── 종합 등급 산출
  const overallVerdict = useMemo(() => {
    const dynamicsAvg = data.visual?.rhythm?.attention_curve?.avg ?? 0;
    const goodBlocks = coachings.filter((c: any) => c.verdict === 'good').length;
    const badBlocks = coachings.filter((c: any) => c.verdict === 'needs_work').length;
    const totalBlocks = coachings.length || 1;
    const goodRatio = goodBlocks / totalBlocks;

    let score = 50;
    if (dynamicsAvg >= 60) score += 15;
    else if (dynamicsAvg >= 50) score += 5;
    else if (dynamicsAvg < 40) score -= 15;
    else score -= 5;
    score += goodRatio * 20 - (badBlocks / totalBlocks) * 20;
    if (exposurePct >= 80) score += 10;
    else if (exposurePct < 50) score -= 10;
    if (strengths.length > improvements.length) score += 5;
    else if (improvements.length > strengths.length + 1) score -= 5;
    score = Math.max(0, Math.min(100, Math.round(score)));

    if (score >= 75) return { gradient: 'from-emerald-500/10 to-emerald-500/5', border: 'border-emerald-200/60', text: 'text-emerald-700' };
    if (score >= 55) return { gradient: 'from-indigo-500/10 to-indigo-500/5', border: 'border-indigo-200/60', text: 'text-indigo-700' };
    if (score >= 35) return { gradient: 'from-amber-500/10 to-amber-500/5', border: 'border-amber-200/60', text: 'text-amber-700' };
    return { gradient: 'from-red-500/10 to-red-500/5', border: 'border-red-200/60', text: 'text-red-600' };
  }, [coachings, exposurePct, strengths.length, improvements.length, data.visual]);

  return (
    <div className="report-content space-y-5 pb-28 lg:pb-4">

      {/* ━━━━ 0. 종합 평가 ━━━━ */}
      <div className={`relative overflow-hidden rounded-2xl border ${overallVerdict.border} bg-gradient-to-br ${overallVerdict.gradient} p-5 sm:p-6`}>
        {/* 배경 장식 */}
        <div className="absolute top-0 right-0 w-32 h-32 rounded-full bg-white/10 -translate-y-1/2 translate-x-1/3 blur-2xl" />
        <div className="relative">
          <p className="text-xs font-semibold text-gray-400 mb-3">종합 평가</p>
          {evaluation?.summary ? (
            <p className={`text-sm ${overallVerdict.text} leading-[1.8] font-medium`}>{renderRichText(evaluation.summary)}</p>
          ) : (
            <p className="text-sm text-gray-500 leading-relaxed">분석 데이터를 기반으로 종합 평가가 생성됩니다.</p>
          )}
        </div>
      </div>

      {/* ━━━━ 1. 시장 & 타겟 ━━━━ */}
      <ReportSection title="시장 & 타겟">
        {audience ? (
          <div className="space-y-3">
            <Prose>
              <p>
                <strong>{data.product?.name || '해당 제품'}</strong>은
                {data.identity?.category_ko && <> <strong>{data.identity.category_ko}</strong>{data.identity.sub_category_ko && ` > ${data.identity.sub_category_ko}`} 카테고리의 제품으로,</>}
                {' '}<strong>{audience.primary_target}</strong>을 타겟으로 합니다.
              </p>
            </Prose>

            {/* 타겟 프로필 */}
            {(audience.age_range?.length === 2 || audience.pain_points.length > 0) && (
              <InfoCard className="space-y-1.5">
                {audience.age_range?.length === 2 && (
                  <KV label="연령/성별">
                    {audience.age_range[0]}~{audience.age_range[1]}세
                    {audience.gender && audience.gender !== 'all' && ` · ${audience.gender === 'female' ? '여성' : '남성'}`}
                  </KV>
                )}
                {audience.pain_points.length > 0 && (
                  <KV label="고민">{audience.pain_points.join(', ')}</KV>
                )}
              </InfoCard>
            )}

            {/* 2×2 그리드 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {audience.interests.length > 0 && (
                <InfoCard>
                  <p className="text-xs font-semibold text-indigo-600 mb-1.5">주요 관심사</p>
                  <p className="text-sm text-gray-700 leading-relaxed">{audience.interests.join(', ')}</p>
                </InfoCard>
              )}
              {audience.effective_keywords?.length > 0 && (
                <InfoCard>
                  <p className="text-xs font-semibold text-indigo-600 mb-1.5">효과적인 키워드</p>
                  <p className="text-sm text-gray-700 leading-relaxed">{audience.effective_keywords.join(', ')}</p>
                </InfoCard>
              )}
              {audience.purchase_triggers.length > 0 && (
                <InfoCard>
                  <p className="text-xs font-semibold text-indigo-600 mb-1.5">구매 결정 요인</p>
                  <p className="text-sm text-gray-700 leading-relaxed">{audience.purchase_triggers.join(', ')}</p>
                </InfoCard>
              )}
              {audience.bounce_factors?.length > 0 && (
                <InfoCard>
                  <p className="text-xs font-semibold text-indigo-600 mb-1.5">이탈 요인</p>
                  <p className="text-sm text-gray-700 leading-relaxed">{audience.bounce_factors.join(', ')}</p>
                </InfoCard>
              )}
            </div>

            {(audience.content_summary || (audience as any)?.platform_fit) && (
              <InfoCard>
                <p className="text-xs font-medium text-gray-400 mb-1">콘텐츠 한줄평</p>
                <p className="text-sm text-gray-700 leading-relaxed">{audience.content_summary || (audience as any)?.platform_fit}</p>
              </InfoCard>
            )}
          </div>
        ) : meta?.target_audience ? (
          <Prose><p>{meta.target_audience}</p></Prose>
        ) : (
          <p className="text-xs text-gray-400 py-2">타겟 분석 데이터가 아직 없습니다.</p>
        )}
      </ReportSection>

      {/* ━━━━ 2. 콘텐츠 구조 ━━━━ */}
      <ReportSection title="콘텐츠 구조">
        <div className="space-y-4">

          {/* 핵심 수치 — 한눈에 */}
          <div className="flex items-center justify-around py-3 rounded-xl bg-gray-50/80 border border-gray-100/60">
            <Stat label="길이" value={`${duration.toFixed(0)}s`} />
            <div className="w-px h-8 bg-gray-200/60" />
            <Stat label="블록" value={`${blocks.length}`} />
            <div className="w-px h-8 bg-gray-200/60" />
            <Stat label="컷" value={`${totalCuts}`} />
            <div className="w-px h-8 bg-gray-200/60" />
            <Stat label="평균 컷" value={`${avgCut}s`} sub={avgCut <= 2 ? '빠름' : avgCut <= 4 ? '보통' : '느림'} />
          </div>

          {/* 블록 흐름 */}
          <div>
            <p className="text-xs font-medium text-gray-400 mb-2">영상 흐름</p>
            <div className="flex flex-wrap items-center gap-1">
              {blocks.map((b, i) => {
                const bt = b.block_type || '';
                const color = (BLOCK_EVAL_COLORS[bt] as string) || '#9CA3AF';
                const label = bt ? getBlockLabel(bt, lang) : `${i + 1}`;
                return (
                  <span key={i} className="flex items-center">
                    {i > 0 && <span className="mx-0.5 text-gray-300 text-xs">→</span>}
                    <span
                      className="text-xs font-medium px-2 py-0.5 rounded-lg"
                      style={{ backgroundColor: `${color}15`, color }}
                    >
                      {label}
                    </span>
                  </span>
                );
              })}
            </div>
          </div>

          {/* 셀링 + 훅 + 소구 — 그루핑 카드 */}
          <InfoCard className="space-y-3">
            {data.product?.core_selling_point && (
              <KV label="핵심 약속"><strong>{data.product.core_selling_point}</strong></KV>
            )}
            {positioning?.unique_angle && (
              <KV label="차별화">{positioning.unique_angle}</KV>
            )}
            {hookAnalysis && (
              <KV label="훅 전략">
                {hookAnalysis.hook_end_sec ?? 3}초 구간,
                {hookAnalysis.script_hook_type && <> {hookAnalysis.script_hook_type.replace(/_/g, ' ')}</>}
                {hookAnalysis.visual_hook_type && <> + {hookAnalysis.visual_hook_type.replace(/_/g, ' ')}</>}
              </KV>
            )}
            {styleTop && <KV label="연출">{styleTop}</KV>}
            {appealSummary.length > 0 && (
              <KV label="주요 소구">
                <div className="flex flex-wrap gap-1.5">
                  {appealSummary.map((a) => (
                    <span key={a.type} className="text-xs px-2 py-0.5 rounded-md bg-white border border-gray-100 text-gray-600">
                      {a.label} <span className="text-gray-400">{a.count}</span>
                    </span>
                  ))}
                </div>
              </KV>
            )}
            <div className="pt-2 border-t border-gray-100/60 flex gap-4 text-xs text-gray-400">
              <span>제품 첫 등장 <strong className="text-gray-600">{productFirst.toFixed(1)}s</strong></span>
              <span>노출률 <strong className={exposurePct >= 80 ? 'text-emerald-600' : exposurePct < 50 ? 'text-red-500' : 'text-gray-600'}>{exposurePct}%</strong></span>
            </div>
          </InfoCard>
        </div>
      </ReportSection>

      {/* ━━━━ 3. 진단 ━━━━ */}
      <ReportSection title="진단">
        <div className="space-y-4">

          {/* 잘된 점 + 개선 포인트 — 2컬럼 */}
          {(strengths.length > 0 || improvements.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {strengths.length > 0 && (
                <InfoCard>
                  <Label>잘된 점</Label>
                  <ul className="space-y-3">
                    {strengths.map((s, i) => (
                      <li key={i} className="flex gap-2.5">
                        <span className="text-emerald-400 shrink-0 mt-1.5 text-[6px]">●</span>
                        <div>
                          <p className="text-sm font-semibold text-gray-900 leading-[1.6]">{renderRichText(s.fact)}</p>
                          {s.comment && <p className="text-xs text-gray-400 leading-[1.7] mt-1 pl-0.5">{renderRichText(s.comment)}</p>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </InfoCard>
              )}
              {improvements.length > 0 && (
                <InfoCard>
                  <Label>개선 포인트</Label>
                  <ul className="space-y-3">
                    {improvements.map((imp, i) => (
                      <li key={i} className="flex gap-2.5">
                        <span className="text-amber-400 shrink-0 mt-1.5 text-[6px]">●</span>
                        <div>
                          <p className="text-sm font-semibold text-gray-900 leading-[1.6]">{renderRichText(imp.fact)}</p>
                          {imp.suggestion && <p className="text-xs text-gray-500 leading-[1.7] mt-1 pl-0.5">→ {renderRichText(imp.suggestion)}</p>}
                        </div>
                      </li>
                    ))}
                  </ul>
                </InfoCard>
              )}
            </div>
          )}

          {/* 블록별 진단 — 컴팩트 테이블형 */}
          {coachings.length > 0 && (
            <InfoCard>
              <Label>블록별 진단</Label>
              <div className="space-y-0 divide-y divide-gray-100/60">
                {coachings.map((c: any, i: number) => {
                  const block = blocks[(c.block_index ?? 1) - 1];
                  const bt = block?.block_type || '';
                  const color = (BLOCK_EVAL_COLORS[bt] as string) || '#9CA3AF';
                  const label = bt ? getBlockLabel(bt, lang) : `블록 ${c.block_index}`;
                  const verdictDot = c.verdict === 'good' ? 'text-emerald-400' : c.verdict === 'warning' ? 'text-amber-400' : 'text-red-400';

                  // assessment 첫 문장만 추출
                  const firstSentence = (c.assessment || '').split(/[.!?]\s/)[0] + (c.assessment?.match(/[.!?]/) ? '.' : '');

                  return (
                    <div key={i} className="flex items-start gap-2.5 py-2.5 first:pt-0 last:pb-0">
                      <span className={`${verdictDot} text-[6px] shrink-0 mt-2`}>●</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="text-xs font-medium px-1.5 py-0.5 rounded-md"
                            style={{ backgroundColor: `${color}12`, color }}
                          >
                            {c.block_index}. {label}
                          </span>
                          {c.time_range && (
                            <span className="text-xs text-gray-300 font-mono">
                              {Number(c.time_range[0]).toFixed(0)}–{Number(c.time_range[1]).toFixed(0)}s
                            </span>
                          )}
                        </div>
                        <p className="text-sm text-gray-600 leading-[1.6] mt-0.5">{renderRichText(firstSentence)}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </InfoCard>
          )}
        </div>
      </ReportSection>

      {/* ━━━━ 4. 설득 전략 ━━━━ */}
      {(evaluation?.core_persuasion || positioning?.why_it_works) && (
        <ReportSection title="설득 전략">
          <InfoCard>
            <Prose>
              {evaluation?.core_persuasion && <p>{renderRichText(evaluation.core_persuasion)}</p>}
              {positioning?.why_it_works && <p className="text-gray-500">{renderRichText(positioning.why_it_works)}</p>}
            </Prose>
          </InfoCard>
        </ReportSection>
      )}

      {/* ━━━━ 5. 넥스트 액션 ━━━━ */}
      {improvements.filter(imp => imp.suggestion).length > 0 && (
        <ReportSection title="넥스트 액션" subtitle="다음 제작 시 적용할 것">
          <div className="space-y-2">
            {improvements
              .filter((imp) => imp.suggestion)
              .map((imp, i) => (
                <div key={i} className="flex gap-3 items-start rounded-xl bg-indigo-50/50 border border-indigo-100/40 p-3.5">
                  <span className="text-indigo-500 font-bold text-sm shrink-0 mt-0.5">{i + 1}</span>
                  <p className="text-sm text-gray-700 leading-[1.7]">{renderRichText(imp.suggestion)}</p>
                </div>
              ))}
          </div>
        </ReportSection>
      )}
    </div>
  );
}
