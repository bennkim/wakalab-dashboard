import { useState, useMemo, useEffect } from 'react';
import type { RecipeJSON } from '../../types/recipe';
import { getBlockLabel, BLOCK_EVAL_COLORS, formatAppealType } from '../../lib/recipe-utils';
import { ReportSection } from './ui/ReportSection';

type ClaimRow = {
  type: string;
  claim: string;
  blockIdx: number;
  blockLabel: string;
  blockColor: string;
  start: number;
  end: number;
  visualEmphasis: string;
};

export default function ClaimFlowSection({ data, lang, onHighlightBlocks, playRange }: { data: RecipeJSON; lang: string; onHighlightBlocks?: (blockIndices: number[]) => void; playRange?: (start: number, end: number) => void }) {
  const claimGroups = (data.product as any)?.claim_groups || [];

  const { blocks, allClaims, groups, sortedTypes, dominantTypeByBlock } = useMemo(() => {
    const _blocks = data.script?.blocks || [];
    const _blockAnalyses = ((data.product as any)?.block_analyses || []) as any[];
    const _allClaims: ClaimRow[] = [];

    _blockAnalyses.forEach((ba: any) => {
      const idx = (ba.block_index ?? 1) - 1;
      const block = _blocks[idx];
      if (!block) return;
      const [start, end] = block.time_range || [0, 0];
      const blockType = block.block_type || '';
      const blockLabel = blockType ? getBlockLabel(blockType, lang) : `블록 ${idx + 1}`;
      const blockColor = (BLOCK_EVAL_COLORS[blockType] as string | undefined) || '#6B7280';
      const visualEmphasis = ba.visual_emphasis || '';
      (ba.claims || []).forEach((c: any) => {
        const text = c.claim || c.text;
        if (!text) return;
        _allClaims.push({
          type: c.type || c.appeal_direction || 'other',
          claim: text,
          blockIdx: idx,
          blockLabel,
          blockColor,
          start: Number(start),
          end: Number(end),
          visualEmphasis,
        });
      });
    });

    const _groups: Record<string, ClaimRow[]> = {};
    _allClaims.forEach((c) => { (_groups[c.type] ||= []).push(c); });
    const _sortedTypes = Object.entries(_groups).sort((a, b) => b[1].length - a[1].length).map(([t]) => t);

    const _counts: Record<number, Record<string, number>> = {};
    _allClaims.forEach((c) => {
      (_counts[c.blockIdx] ||= {});
      _counts[c.blockIdx][c.type] = (_counts[c.blockIdx][c.type] || 0) + 1;
    });
    const _dominant = new Map<number, string | undefined>();
    Object.entries(_counts).forEach(([idxStr, m]) => {
      const dom = Object.entries(m).sort((a, b) => b[1] - a[1])[0]?.[0];
      if (dom) _dominant.set(Number(idxStr), dom);
    });

    return {
      blocks: _blocks,
      allClaims: _allClaims,
      groups: _groups,
      sortedTypes: _sortedTypes,
      dominantTypeByBlock: _dominant,
    };
  }, [data, lang]);

  const [activeType, setActiveType] = useState<string>(sortedTypes[0] || '');

  // 소구 포인트 탭이 바뀔 때 해당 블록 인덱스를 부모에 전달
  const currentItems = groups[activeType] || [];
  const highlightBlockIdxs = useMemo(
    () => [...new Set(currentItems.map((c) => c.blockIdx))],
    [currentItems],
  );
  useEffect(() => {
    onHighlightBlocks?.(highlightBlockIdxs);
    return () => onHighlightBlocks?.([]);
  }, [highlightBlockIdxs, onHighlightBlocks]);

  if (allClaims.length === 0 || sortedTypes.length === 0) return null;
  const groupTheme = claimGroups.find((g: any) => g.type === activeType);

  return (
    <ReportSection title="메시지 흐름" subtitle="어떤 메시지를 · 어느 구간에서 · 어떤 화면으로 보여줬나">

      {blocks.length > 0 && (
        <div className="mb-4 pb-4 border-b border-gray-100">
          <p className="text-xs font-medium text-gray-400 mb-2">영상 구간 흐름</p>
          <div className="flex flex-wrap items-center gap-y-1.5">
            {blocks.map((b: any, i: number) => {
              const bt = b.block_type || '';
              const bl = bt ? getBlockLabel(bt, lang) : `블록 ${i + 1}`;
              const bc = (BLOCK_EVAL_COLORS[bt] as string | undefined) || '#9CA3AF';
              const isHighlighted = currentItems.some((c) => c.blockIdx === i);
              const dominantType = dominantTypeByBlock.get(i);
              const clickable = !!dominantType;
              return (
                <span key={i} className="flex items-center">
                  {i > 0 && <span className="mx-1 text-gray-300 text-xs">→</span>}
                  <button
                    type="button"
                    onClick={() => {
                      if (dominantType) setActiveType(dominantType);
                      const [start, end] = b.time_range || [0, 0];
                      if (playRange) playRange(start, end);
                    }}
                    disabled={!clickable}
                    className={`text-xs font-medium px-2 py-0.5 rounded-full transition-all ${
                      isHighlighted ? 'ring-2 ring-offset-1 scale-105' : 'opacity-50 hover:opacity-80'
                    } ${clickable ? 'cursor-pointer' : 'cursor-default'}`}
                    style={{
                      backgroundColor: `${bc}18`,
                      color: bc,
                      ['--tw-ring-color' as any]: bc,
                    }}
                    title={dominantType ? `${formatAppealType(dominantType)} 메시지 보기` : ''}
                  >
                    {i + 1}. {bl}
                  </button>
                </span>
              );
            })}
          </div>
        </div>
      )}

      <p className="text-xs font-medium text-gray-400 mb-2">소구 포인트</p>
      <div className="flex flex-wrap gap-1.5 mb-4">
        {sortedTypes.map((type) => {
          const isActive = type === activeType;
          const count = groups[type].length;
          return (
            <button
              key={type}
              onClick={() => setActiveType(type)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                isActive ? 'bg-gray-900 text-white' : 'bg-gray-50 text-gray-600 border border-gray-100 hover:bg-gray-100'
              }`}
            >
              {formatAppealType(type)}
              <span className={`text-xs px-1.5 py-0.5 rounded-md ${isActive ? 'bg-white/20 text-white' : 'bg-white text-gray-500'}`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {groupTheme && (groupTheme.core_message || groupTheme.theme) && (
        <div className="mb-3 rounded-xl bg-indigo-50/80 border border-indigo-100/60 p-3.5">
          <p className="text-xs font-medium text-indigo-500 mb-0.5">핵심 메시지</p>
          <p className="text-sm font-semibold text-indigo-900 leading-relaxed">
            {groupTheme.core_message || groupTheme.theme}
          </p>
        </div>
      )}

      <div className="space-y-2">
        {currentItems.map((c, ci) => (
          <div
            key={ci}
            className="rounded-xl bg-gray-50/80 border border-gray-100/60 p-3.5"
          >
            <p className="text-sm text-gray-800 font-medium leading-[1.7] mb-2">"{c.claim}"</p>
            <div className="flex items-center gap-2 text-xs">
              <span
                className="font-medium px-2 py-0.5 rounded-lg"
                style={{ backgroundColor: `${c.blockColor}15`, color: c.blockColor }}
              >
                {c.blockIdx + 1}. {c.blockLabel}
              </span>
              <span className="text-gray-400 font-mono">{c.start.toFixed(0)}–{c.end.toFixed(0)}s</span>
            </div>
            {c.visualEmphasis && (
              <p className="text-xs text-gray-400 leading-relaxed mt-2 pt-2 border-t border-gray-100/60">
                {c.visualEmphasis}
              </p>
            )}
          </div>
        ))}
      </div>
    </ReportSection>
  );
}
