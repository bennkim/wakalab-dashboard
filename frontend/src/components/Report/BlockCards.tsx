import { useRef, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import i18next from 'i18next';
import { Play, Pause, ChevronDown } from 'lucide-react';
import type { RecipeJSON, VisualScene, ProductClaim, ScriptBlock, AttentionPoint } from '../../types/recipe';
import { formatTime, BLOCK_LABELS, getBlockLabel, getDynamicsInterpretation, getDynamicsLevel, getAlphaLabel, ALPHA_COLORS, BLOCK_EVAL_COLORS, renderRichText, formatAppealType } from '../../lib/recipe-utils';
import { ReportSection } from './ui/ReportSection';

/* ── 역할 태그 색상 (SceneCards와 동일) ─────────────────────── */

const ROLE_STYLE: Record<string, { color: string; bg: string }> = {
  hook: { color: '#EF4444', bg: 'bg-red-50' },
  pain_point: { color: '#F97316', bg: 'bg-orange-50' },
  differentiation: { color: '#3B82F6', bg: 'bg-blue-50' },
  proof: { color: '#10B981', bg: 'bg-emerald-50' },
  benefit: { color: '#8B5CF6', bg: 'bg-violet-50' },
  social_proof: { color: '#EAB308', bg: 'bg-yellow-50' },
  cta: { color: '#EC4899', bg: 'bg-pink-50' },
  authority: { color: '#6366F1', bg: 'bg-indigo-50' },
  demo: { color: '#059669', bg: 'bg-emerald-50' },
  promotion: { color: '#F97316', bg: 'bg-orange-50' },
};

/* ── 블록 데이터 조합 ─────────────────────── */

export interface BlockData {
  blockIndex: number;
  block: ScriptBlock;
  role: string;
  roleConfig: { color: string; bg: string };
  roleKey: string;
  timeRange: [number, number];
  matchedScenes: VisualScene[];
  thumbnailUrl: string | null;
  claims: Array<{ type: string; claim: string | undefined; strategy?: string }>;
  dynamicsAvg: number;
  overallAvg: number;
  changeLabel: string;
  isHighlight: boolean;
  alphas: Array<{ category: string; value: string }>;
  coaching?: {
    verdict: string;
    assessment: string;
    suggestion?: string;
  };
  improvements: Array<{ fact?: string; comment?: string; suggestion?: string }>;
  strengths: Array<{ fact?: string; comment?: string }>;
  appealPoints: Array<{ type: string; claim: string; visualEmphasis?: string }>;
}

export function buildBlockDataList(data: RecipeJSON, thumbnails: Record<string, string> = {}): BlockData[] {
  const blocks: ScriptBlock[] = data.script?.blocks || [];
  const scenes: VisualScene[] = data.visual?.scenes || [];
  const claims: ProductClaim[] = data.product?.claims || [];
  const points: AttentionPoint[] = data.visual?.rhythm?.attention_curve?.points || [];
  const overallAvg = data.visual?.rhythm?.attention_curve?.avg ?? 0;

  return blocks.map((block, idx) => {
    const [start, end] = block.time_range;
    const blockType = block.block_type || '';
    const role = blockType || (block as any).block || block.summary || '';
    const roleKey = blockType || role;
    // 타임라인과 동일한 색상 팔레트 사용 (BLOCK_EVAL_COLORS)
    const evalColor = BLOCK_EVAL_COLORS[blockType] || BLOCK_EVAL_COLORS[role];
    const rc = evalColor
      ? { color: evalColor, bg: 'bg-gray-50' }
      : ROLE_STYLE[blockType] || ROLE_STYLE[role] || { color: '#6B7280', bg: 'bg-gray-50' };

    // 매칭 씬: 블록 time_range와 겹치는 씬
    const matchedScenes = scenes.filter(
      (s) => s.time_range[0] < end && s.time_range[1] > start,
    );

    // 대표 썸네일: 매칭 씬 중 첫 번째
    const thumbnailUrl = matchedScenes.length > 0
      ? thumbnails[String(matchedScenes[0].scene_id)] || null
      : null;

    // 소구: 시간 겹치는 claims
    const matchedClaims = claims
      .filter((c) => c.time_range ? c.time_range[0] < end && c.time_range[1] > start : true)
      .map((c) => ({ type: c.type, claim: c.claim, strategy: c.strategy }));

    // 변화량: 해당 구간 평균
    const blockPoints = points.filter((p) => p.t >= start && p.t <= end);
    const dynamicsAvg = blockPoints.length > 0
      ? Math.round(blockPoints.reduce((sum, p) => sum + p.score, 0) / blockPoints.length)
      : 0;
    const diff = dynamicsAvg - overallAvg;
    const isHighlight = diff > 10;
    const changeLabel = dynamicsAvg === 0
      ? '-'
      : diff > 5
        ? `${dynamicsAvg} (${i18next.t('blockCards.aboveAvg', { avg: overallAvg })})`
        : diff < -5
          ? `${dynamicsAvg} (${i18next.t('blockCards.belowAvg', { avg: overallAvg })})`
          : `${dynamicsAvg} (${i18next.t('blockCards.atAvg', { avg: overallAvg })})`;

    // 알파: 블록 레벨 (alpha_emotion/alpha_structure/alpha_connection 필드)
    const alphas: Array<{ category: string; value: string }> = [];
    if (block.alpha_emotion && block.alpha_emotion !== 'null') alphas.push({ category: 'emotion', value: block.alpha_emotion });
    if (block.alpha_structure && block.alpha_structure !== 'null') alphas.push({ category: 'structure', value: block.alpha_structure });
    if (block.alpha_connection && block.alpha_connection !== 'null') alphas.push({ category: 'connection', value: block.alpha_connection });

    // block_analyses 소구 포인트
    const blockAnalyses = ((data.product as any)?.block_analyses || []) as any[];
    const ba = blockAnalyses.find((a: any) => (a.block_index ?? 1) - 1 === idx);
    const visualEmphasis: string = ba?.visual_emphasis || '';
    const rawAppeals: Array<{ type: string; claim: string }> = [];
    if (ba?.claims) {
      (ba.claims as any[]).forEach((c: any) => {
        const text = c.claim || c.text;
        if (text) rawAppeals.push({ type: c.type || c.appeal_direction || 'other', claim: text });
      });
    }
    // 중복 제거 (동일 claim 텍스트)
    const seen = new Set<string>();
    const appealPoints = rawAppeals.filter((a) => {
      if (seen.has(a.claim)) return false;
      seen.add(a.claim);
      return true;
    }).map((a) => ({ ...a, visualEmphasis }));

    // P13 block_coachings 매칭 (block_index는 1-based)
    const coachings = (data.evaluation as any)?.block_coachings || [];
    // 1-based(R105 이후) 또는 0-based(기존) 둘 다 매칭
    const matched = coachings.find((c: any) => c.block_index === idx + 1 || c.block_index === idx);
    const coaching = matched
      ? { verdict: matched.verdict, assessment: matched.assessment, suggestion: matched.suggestion }
      : undefined;

    // 전체 improvements를 블록별로 매칭:
    //   1) imp.block_index === idx+1 (LLM이 직접 부여한 경우)
    //   2) fact/comment/suggestion 본문에 "블록 N" 언급
    //   3) block_type / role 라벨 키워드 언급
    const targetNum = idx + 1;
    const roleKeywords = [blockType, role, BLOCK_LABELS[blockType], BLOCK_LABELS[role]]
      .filter((s): s is string => typeof s === 'string' && s.length > 0);
    // "블록 1", "블록 1, 2, 9", "블록 1·2·3", "블록 1과 2", "블록 1~3" 등을 모두 처리
    const extractBlockNums = (text: string): number[] => {
      const nums: number[] = [];
      const re = /블록\s*([0-9][0-9,\s·、~\-과및and]*)/g;
      let m;
      while ((m = re.exec(text)) !== null) {
        const tail = m[1];
        // 범위 표기 (1~3, 1-3) 처리
        const rangeMatches = tail.matchAll(/(\d+)\s*[~\-]\s*(\d+)/g);
        for (const r of rangeMatches) {
          const a = parseInt(r[1]);
          const b = parseInt(r[2]);
          for (let i = a; i <= b; i++) nums.push(i);
        }
        // 개별 숫자
        const single = tail.match(/\d+/g) || [];
        single.forEach((n) => nums.push(parseInt(n)));
      }
      return nums;
    };
    const matchByBlock = (item: any, ...fields: string[]) => {
      if (typeof item?.block_index === 'number') {
        return item.block_index === targetNum || item.block_index === idx;
      }
      const text = fields.map((f) => item?.[f] || '').join(' ');
      const mentioned = extractBlockNums(text);
      if (mentioned.length > 0) return mentioned.includes(targetNum);
      return roleKeywords.some((kw) => text.includes(kw));
    };
    const allImprovements = (data.evaluation as any)?.improvements || [];
    const improvements = allImprovements.filter((imp: any) => matchByBlock(imp, 'fact', 'comment', 'suggestion'));
    const allStrengths = (data.evaluation as any)?.strengths || [];
    const strengths = allStrengths.filter((s: any) => matchByBlock(s, 'fact', 'comment'));

    return {
      blockIndex: idx,
      block,
      role,
      roleKey,
      roleConfig: rc,
      timeRange: block.time_range,
      matchedScenes,
      thumbnailUrl,
      claims: matchedClaims,
      dynamicsAvg,
      overallAvg,
      changeLabel,
      isHighlight,
      alphas,
      coaching,
      improvements,
      strengths,
      appealPoints,
    };
  });
}

/* ── 블록 내부 서브섹션 (통일 패턴) ── */

function BlockSubSection({ label, accent, children }: {
  label: string;
  accent?: 'emerald' | 'amber';
  children: React.ReactNode;
}) {
  const accentBorder = accent === 'emerald' ? 'border-l-emerald-300' : accent === 'amber' ? 'border-l-amber-300' : '';
  return (
    <div className={`mt-3 pt-3 border-t border-gray-100/80 ${accent ? `border-l-2 ${accentBorder} pl-3` : ''}`}>
      <p className={`text-xs font-medium mb-1.5 ${accent === 'emerald' ? 'text-emerald-600' : accent === 'amber' ? 'text-amber-600' : 'text-gray-400'}`}>{label}</p>
      {children}
    </div>
  );
}

function StrengthBox({ items }: { items: Array<{ fact?: string; comment?: string }> }) {
  const filtered = items.filter((s) => s.comment);
  if (filtered.length === 0) return null;
  return (
    <BlockSubSection label="잘된 점" accent="emerald">
      <ul className="space-y-3">
        {filtered.map((s, i) => (
          <li key={i} className="flex gap-2.5">
            <span className="text-emerald-400 shrink-0 mt-1.5 text-[6px]">●</span>
            <div>
              <p className="text-sm font-semibold text-gray-900 leading-[1.6]">{renderRichText(s.fact)}</p>
              {s.comment && <p className="text-xs text-gray-400 leading-[1.7] mt-1 pl-0.5">{renderRichText(s.comment)}</p>}
            </div>
          </li>
        ))}
      </ul>
    </BlockSubSection>
  );
}

function ImprovementBox({ items, coachingSuggestion }: {
  items: Array<{ fact?: string; comment?: string; suggestion?: string }>;
  coachingSuggestion?: string;
}) {
  const lines: Array<{ headline?: string; body: string }> = [];
  if (coachingSuggestion) lines.push({ body: coachingSuggestion });
  items.forEach((imp) => {
    if (imp.suggestion) lines.push({ headline: imp.fact, body: imp.suggestion });
    else if (imp.comment) lines.push({ headline: imp.fact, body: imp.comment });
  });
  if (lines.length === 0) return null;
  return (
    <BlockSubSection label="개선 제안" accent="amber">
      <ul className="space-y-3">
        {lines.map((l, i) => (
          <li key={i} className="flex gap-2.5">
            <span className="text-amber-400 shrink-0 mt-1.5 text-[6px]">●</span>
            <div>
              {l.headline && <p className="text-sm font-semibold text-gray-900 leading-[1.6]">{renderRichText(l.headline)}</p>}
              <p className="text-xs text-gray-500 leading-[1.7] mt-1 pl-0.5">→ {renderRichText(l.body)}</p>
            </div>
          </li>
        ))}
      </ul>
    </BlockSubSection>
  );
}

/* ── 알파 태그 렌더링 ────────────────────── */

function AlphaTags({ alphas, lang }: { alphas: Array<{ category: string; value: string }>; lang: string }) {
  if (alphas.length === 0) return null;
  return (
    <div className="flex items-center gap-1.5 flex-wrap">
      {alphas.map((a, i) => {
        const ac = ALPHA_COLORS[a.category];
        const icon = a.category === 'emotion' ? 'E' : a.category === 'structure' ? 'S' : 'C';
        return (
          <span
            key={i}
            className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-lg ${ac?.bg || 'bg-gray-50'} ${ac?.text || 'text-gray-600'}`}
          >
            {icon} {getAlphaLabel(a.value, lang)}
          </span>
        );
      })}
    </div>
  );
}

/* ── 블록 카드 컴포넌트 ─────────────────────── */

function BlockCard({
  blockData,
  isActive,
  shouldScrollIntoView,
  onTimeClick,
  onPlay,
  isPlaying,
  onPause,
  playRange,
  collapsible,
}: {
  blockData: BlockData;
  isActive: boolean;
  shouldScrollIntoView: boolean;
  onTimeClick: (start: number, end: number) => void;
  onPlay: (sec: number) => void;
  isPlaying: boolean;
  onPause?: () => void;
  playRange?: (start: number, end: number) => void;
  collapsible: boolean;
}) {
  const { t } = useTranslation();
  const ref = useRef<HTMLDivElement>(null);
  const [userExpanded, setUserExpanded] = useState(false);
  const showBody = !collapsible || userExpanded;

  // 클릭으로 active된 경우에만 스크롤 — 호버 포커스에선 스크롤 금지 (페이지 점프 방지)
  useEffect(() => {
    if (shouldScrollIntoView && ref.current) {
      ref.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [shouldScrollIntoView]);

  const { roleConfig, roleKey, timeRange, block, alphas } = blockData;
  const roleLabel = ROLE_STYLE[roleKey]
    ? t(`blockCards.roleLabels.${roleKey}`)
    : BLOCK_LABELS[roleKey] || getBlockLabel(roleKey) || roleKey;
  const lang = i18next.language?.substring(0, 2) || 'ko';

  // 대표 utterance: 가장 긴 텍스트 1개
  const utterances: any[] = (block as any)?.utterances || [];
  const representativeText = utterances.length > 0
    ? utterances.reduce((longest, utt) => (utt.text?.length || 0) > (longest.text?.length || 0) ? utt : longest).text
    : block.text;

  return (
    <div
      ref={ref}
      data-block-index={blockData.blockIndex}
      className={`bg-white/70 backdrop-blur-sm rounded-2xl border p-5 transition-all ${
        isActive
          ? 'border-indigo-200 ring-1 ring-indigo-100'
          : 'border-gray-200/60 hover:border-gray-300/60'
      } ${block.hook_zone ? 'border-l-2 border-l-red-400' : ''}`}
    >
      {/* ── ❶ Header: 메타 식별 정보 ── */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-semibold text-gray-900">
            {t('blockCards.blockNum', { n: blockData.blockIndex + 1 })}
          </span>
          <span className="text-gray-300">·</span>
          <span
            className="text-xs font-medium px-2 py-0.5 rounded-lg"
            style={{ backgroundColor: `${roleConfig.color}15`, color: roleConfig.color }}
          >
            {roleLabel}
          </span>
          <button
            onClick={() => onTimeClick(timeRange[0], timeRange[1])}
            className="text-xs font-mono text-gray-400 hover:text-indigo-500 transition-colors"
          >
            {formatTime(timeRange[0])}~{formatTime(timeRange[1])}
          </button>
          {block.hook_zone && (
            <span className="text-xs px-2 py-0.5 rounded-lg bg-red-50 text-red-600 font-medium">
              Hook
            </span>
          )}
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation();
            if (isPlaying) {
              onPause?.();
            } else if (playRange) {
              playRange(timeRange[0], timeRange[1]);
            } else {
              onPlay(timeRange[0]);
            }
          }}
          className="flex items-center gap-1 px-2.5 py-1 text-xs text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors shrink-0"
        >
          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          {isPlaying ? '일시정지' : '블록 재생'}
        </button>
        {collapsible && (
          <button
            onClick={(e) => { e.stopPropagation(); setUserExpanded(v => !v); }}
            className="flex items-center text-xs text-gray-400 hover:text-gray-700 ml-1"
            aria-label={userExpanded ? '접기' : '펼치기'}
          >
            <ChevronDown className={`w-4 h-4 transition-transform ${userExpanded ? 'rotate-180' : ''}`} />
          </button>
        )}
      </div>

      {showBody && <>
      {/* ── 대표 발화 ── */}
      {representativeText && (
        <div className="text-sm text-gray-600 leading-relaxed italic">"{representativeText}"</div>
      )}

      {/* ── 현황 평가 ── */}
      {blockData.coaching && (
        <BlockSubSection label="현황 평가">
          <p className="text-sm text-gray-700 leading-relaxed">{renderRichText(blockData.coaching.assessment)}</p>
        </BlockSubSection>
      )}

      {/* ── 잘된 점 ── */}
      <StrengthBox items={blockData.strengths} />

      {/* ── 개선안 ── */}
      <ImprovementBox items={blockData.improvements} coachingSuggestion={blockData.coaching?.suggestion} />

      {/* ── 소구 포인트 ── */}
      {blockData.appealPoints.length > 0 && (
        <BlockSubSection label="소구 포인트">
          <ul className="space-y-2">
            {blockData.appealPoints.map((a, i) => (
              <li key={i} className="text-sm text-gray-700 leading-relaxed">
                <div className="flex items-start gap-2">
                  <span
                    className="shrink-0 text-xs font-medium px-1.5 py-0.5 rounded-md mt-0.5"
                    style={{ backgroundColor: `${blockData.roleConfig.color}18`, color: blockData.roleConfig.color }}
                  >
                    {formatAppealType(a.type)}
                  </span>
                  <span>"{a.claim}"</span>
                </div>
                {a.visualEmphasis && (
                  <p className="text-xs text-gray-400 mt-1 ml-0.5">{a.visualEmphasis}</p>
                )}
              </li>
            ))}
          </ul>
        </BlockSubSection>
      )}

      {/* ── 메트릭 ── */}
      {(blockData.dynamicsAvg > 0 || alphas.length > 0) && (
        <BlockSubSection label="블록 메트릭">
          <div className="flex items-center gap-2 flex-wrap">
            {blockData.dynamicsAvg > 0 && (
              <span className={`text-xs font-medium ${getDynamicsLevel(blockData.dynamicsAvg).color}`}>
                {t('blockCards.immersion')} {blockData.dynamicsAvg}
                {!blockData.coaching && (
                  <span className="text-gray-500 font-normal"> — {getDynamicsInterpretation(blockData.dynamicsAvg)}</span>
                )}
              </span>
            )}
            {blockData.dynamicsAvg > 0 && alphas.length > 0 && <span className="text-gray-300">|</span>}
            <AlphaTags alphas={alphas} lang={lang} />
          </div>
        </BlockSubSection>
      )}
      </>}
    </div>
  );
}

/* ── BlockCards 리스트 ─────────────────────── */

interface Props {
  data: RecipeJSON;
  seekTo: (sec: number) => void;
  thumbnails: Record<string, string>;
  activeBlockIndex: number | null;
  onBlockTimeClick: (start: number, end: number) => void;
  focusedBlockIndex?: number | null;
  isPlaying?: boolean;
  pauseVideo?: () => void;
  playRange?: (start: number, end: number) => void;
}

export default function BlockCards({ data, seekTo, thumbnails, activeBlockIndex, onBlockTimeClick, focusedBlockIndex, isPlaying, pauseVideo, playRange }: Props) {
  const { t } = useTranslation();
  const blockDataList = useMemo(() => buildBlockDataList(data, thumbnails), [data, thumbnails]);

  if (!data.script?.blocks?.length) return null;
  if (blockDataList.length === 0) return null;

  // 타임라인 인디케이터 호버 시 해당 블록만 노출, 벗어나면 전체
  const visibleList =
    focusedBlockIndex != null
      ? blockDataList.filter((bd) => bd.blockIndex === focusedBlockIndex)
      : blockDataList;

  return (
    <ReportSection title={t('blockCards.title')} className="pb-32 lg:pb-4">
      <div className="space-y-2">
        {visibleList.map((bd) => (
          <BlockCard
            key={bd.blockIndex}
            blockData={bd}
            isActive={activeBlockIndex === bd.blockIndex || focusedBlockIndex === bd.blockIndex}
            shouldScrollIntoView={activeBlockIndex === bd.blockIndex}
            onTimeClick={onBlockTimeClick}
            onPlay={seekTo}
            isPlaying={!!isPlaying}
            onPause={pauseVideo}
            playRange={playRange}
            collapsible={focusedBlockIndex == null}
          />
        ))}
      </div>
    </ReportSection>
  );
}
