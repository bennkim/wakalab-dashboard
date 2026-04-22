import { useRef, useCallback, useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { RecipeJSON } from '../../types/recipe';
import { formatTime, getBlockColor, BLOCK_EVAL_COLORS, getBlockLabel } from '../../lib/recipe-utils';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  ResponsiveContainer,
  Tooltip,
  ReferenceLine,
  ReferenceArea,
} from 'recharts';
import { ReportSection } from './ui/ReportSection';

interface Props {
  data: RecipeJSON;
  seekTo: (sec: number) => void;
  scrubTo?: (sec: number) => void;
  thumbnails: Record<string, string>;
  highlightRange?: [number, number] | null;
  onSceneClick?: (sceneId: number) => void;
  currentTime?: number;
  onHoverBlock?: (blockIndex: number | null) => void;
  focusedBlockIndex?: number | null;
  blockMarks?: Array<{ hasStrength: boolean; hasImprovement: boolean }>;
  highlightedBlocks?: number[];
}

/* ── Layer 1: 설득 흐름 컬러바 ──────────────── */

function PersuasionBar({ data, seekTo, duration, onBlockClick, blockMarks, highlightedBlocks }: {
  data: RecipeJSON;
  seekTo: (sec: number) => void;
  duration: number;
  onBlockClick: (idx: number) => void;
  blockMarks?: Array<{ hasStrength: boolean; hasImprovement: boolean }>;
  highlightedBlocks?: number[];
}) {
  const highlightSet = new Set(highlightedBlocks || []);
  const hasHighlight = highlightSet.size > 0;
  const blocks = data.script.blocks;
  if (!blocks.length || duration <= 0) return null;

  const hookEndSec = data.hook_analysis?.hook_end_sec;
  const riskZones = data.risk_zones || [];

  return (
    <div style={{ paddingLeft: 28, paddingRight: 5 }}>
      <div className="relative h-6 rounded-lg overflow-visible">
        {blocks.map((block, i) => {
          const left = (block.time_range[0] / duration) * 100;
          const width = ((block.time_range[1] - block.time_range[0]) / duration) * 100;
          const color = (block.block_type && BLOCK_EVAL_COLORS[block.block_type]) || getBlockColor(i);
          const mark = blockMarks?.[i];
          const isHl = highlightSet.has(i);
          const dimmed = hasHighlight && !isHl;
          return (
            <button
              key={i}
              className={`absolute top-0 h-full cursor-pointer hover:brightness-110 transition-all group ${isHl ? 'ring-2 ring-offset-1 ring-indigo-400 z-10 scale-y-110' : ''}`}
              style={{ left: `${left}%`, width: `${Math.max(width, 1)}%`, backgroundColor: color, opacity: dimmed ? 0.3 : 1 }}
              onClick={() => { seekTo(block.time_range[0]); onBlockClick(i); }}
              title={`${block.block_type ? getBlockLabel(block.block_type) + ' | ' : ''}${block.summary || block.persuasion_role} ${formatTime(block.time_range[0])}–${formatTime(block.time_range[1])}`}
            >
              {width > 12 && (
                <span className="absolute inset-0 flex items-center justify-center text-[9px] text-white/90 font-medium opacity-0 group-hover:opacity-100 transition-opacity truncate px-1">
                  {block.block_type ? getBlockLabel(block.block_type) : (block.summary || block.persuasion_role)}
                </span>
              )}
              {/* 잘된 점 / 개선안 마커 */}
              {mark && (mark.hasStrength || mark.hasImprovement) && (
                <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 flex gap-0.5">
                  {mark.hasStrength && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 ring-1 ring-white" title="잘된 점" />
                  )}
                  {mark.hasImprovement && (
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 ring-1 ring-white" title="개선안" />
                  )}
                </span>
              )}
            </button>
          );
        })}

        {/* Hook Zone overlay */}
        {hookEndSec != null && hookEndSec > 0 && (
          <div
            className="absolute top-0 h-full bg-red-500/10 border-l-2 border-red-400 z-10 pointer-events-none flex items-center"
            style={{ left: '0%', width: `${(hookEndSec / duration) * 100}%` }}
          >
            <span className="text-[8px] text-red-400 font-semibold ml-1">Hook</span>
          </div>
        )}

        {/* Risk zones overlay */}
        {riskZones.map((zone, i) => (
          <div
            key={`rz-${i}`}
            className={`absolute top-0 h-full z-10 pointer-events-auto cursor-default ${
              zone.risk_level === 'high' ? 'bg-red-500/15' : 'bg-yellow-500/15'
            }`}
            style={{
              left: `${(zone.time_range[0] / duration) * 100}%`,
              width: `${((zone.time_range[1] - zone.time_range[0]) / duration) * 100}%`,
            }}
            title={zone.reason}
          />
        ))}
      </div>
    </div>
  );
}

/* ── Layer 2: 시각 변화량 곡선 + 블록 경계 세로선 ──────────────── */

function AttentionCurve({ data, duration, highlightRange }: { data: RecipeJSON; duration: number; highlightRange?: [number, number] | null }) {
  const { t } = useTranslation();
  const rhythm = data.visual.rhythm;
  const blocks = data.script.blocks;
  const riskZones = data.risk_zones || [];

  const hasChart = (rhythm?.attention_curve?.points?.length ?? 0) > 0;
  if (!hasChart) return null;

  const chartData = rhythm!.attention_curve.points.map((p) => ({
    time: p.t,
    score: p.score,
  }));
  const avg = rhythm!.attention_curve.avg ?? 0;

  // Block boundary times (unique, excluding 0 and duration)
  const boundaries = new Set<number>();
  blocks.forEach((b) => {
    if (b.time_range[0] > 0) boundaries.add(b.time_range[0]);
    if (b.time_range[1] < duration) boundaries.add(b.time_range[1]);
  });

  return (
    <ResponsiveContainer width="100%" height={140}>
      <AreaChart data={chartData} margin={{ top: 5, right: 5, bottom: 0, left: 0 }}>
        <defs>
          <linearGradient id="utGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#6366f1" stopOpacity={0.18} />
            <stop offset="100%" stopColor="#6366f1" stopOpacity={0.02} />
          </linearGradient>
        </defs>

        <XAxis
          dataKey="time"
          tickFormatter={(v: number) => formatTime(v)}
          tick={{ fontSize: 10, fill: '#9ca3af' }}
          axisLine={{ stroke: '#e5e7eb' }}
          tickLine={false}
          domain={[0, duration]}
          type="number"
        />
        <YAxis domain={[0, 100]} tick={{ fontSize: 10, fill: '#9ca3af' }} axisLine={false} tickLine={false} width={28} />

        <Tooltip
          contentStyle={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: '6px', fontSize: '11px' }}
          content={({ active, payload, label }) => {
            if (!active || !payload || payload.length === 0) return null;
            const sec = Number(label);
            const score = payload[0]?.value;
            const block = blocks.find((b) => b.time_range[0] <= sec && b.time_range[1] >= sec);
            const blockColor = block
              ? (block.block_type && BLOCK_EVAL_COLORS[block.block_type]) || getBlockColor(blocks.indexOf(block))
              : '#9ca3af';
            const blockLabel = block
              ? (block.block_type ? getBlockLabel(block.block_type) : (block.summary || block.persuasion_role || `블록 ${blocks.indexOf(block) + 1}`))
              : null;
            return (
              <div className="bg-white border border-gray-200 rounded-md px-2 py-1.5 shadow-sm text-[11px]">
                <div className="text-gray-500 mb-0.5">{formatTime(sec)}</div>
                <div className="text-gray-700">{t('timeline.dynamics')} : <span className="font-medium">{score}</span></div>
                {blockLabel && (
                  <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded" style={{ backgroundColor: `${blockColor}18`, color: blockColor }}>
                    <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: blockColor }} />
                    {blockLabel}
                  </div>
                )}
              </div>
            );
          }}
        />

        {/* Block color bands */}
        {blocks.map((block, i) => (
          <ReferenceArea
            key={`b-${i}`}
            x1={block.time_range[0]}
            x2={block.time_range[1]}
            fill={(block.block_type && BLOCK_EVAL_COLORS[block.block_type]) || getBlockColor(i)}
            fillOpacity={0.06}
          />
        ))}

        {/* Block boundary vertical lines */}
        {[...boundaries].map((t) => (
          <ReferenceLine
            key={`bl-${t}`}
            x={t}
            stroke="#d1d5db"
            strokeDasharray="3 3"
            strokeWidth={1}
          />
        ))}

        {/* Risk zones */}
        {riskZones.map((zone, i) => (
          <ReferenceArea
            key={`r-${i}`}
            x1={zone.time_range[0]}
            x2={zone.time_range[1]}
            fill={zone.risk_level === 'high' ? '#EF4444' : '#F59E0B'}
            fillOpacity={zone.risk_level === 'high' ? 0.12 : 0.08}
          />
        ))}

        {/* Highlight range from scene card click */}
        {highlightRange && (
          <ReferenceArea
            x1={highlightRange[0]}
            x2={highlightRange[1]}
            fill="#6366f1"
            fillOpacity={0.15}
          />
        )}

        {/* 50점 기준선 — 몰입도 임계 */}
        <ReferenceLine
          y={50}
          stroke="#ef4444"
          strokeDasharray="3 3"
          strokeWidth={1}
          label={{ value: '50', position: 'right', fontSize: 9, fill: '#ef4444' }}
        />

        {/* Average line */}
        <ReferenceLine
          y={avg}
          stroke="#d1d5db"
          strokeDasharray="4 4"
          label={{ value: `avg ${avg}`, position: 'right', fontSize: 9, fill: '#9ca3af' }}
        />

        {/* Attention curve */}
        <Area
          type="monotone"
          dataKey="score"
          stroke="#6366f1"
          fill="url(#utGrad)"
          strokeWidth={1.5}
          dot={false}
          activeDot={{ r: 3, fill: '#6366f1', stroke: '#fff', strokeWidth: 2 }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/* ── Layer 3: 블록 요약 라벨 ──────────────────── */

function ScriptBlocks({ data, duration, onBlockClick, selectedBlock }: {
  data: RecipeJSON;
  duration: number;
  onBlockClick: (idx: number) => void;
  selectedBlock: number | null;
}) {
  const blocks = data.script.blocks;
  if (!blocks.length || duration <= 0) return null;

  return (
    <div className="relative h-auto min-h-[28px]" style={{ paddingLeft: 28, paddingRight: 5 }}>
      {blocks.map((block, i) => {
        const left = (block.time_range[0] / duration) * 100;
        const width = ((block.time_range[1] - block.time_range[0]) / duration) * 100;
        const color = (block.block_type && BLOCK_EVAL_COLORS[block.block_type]) || getBlockColor(i);
        const isSelected = selectedBlock === i;
        const label = block.block_type ? getBlockLabel(block.block_type) : (block.summary || block.persuasion_role || `블록 ${i + 1}`);

        return (
          <button
            key={i}
            className={`absolute top-0 px-1 py-1 text-[10px] leading-tight rounded cursor-pointer transition-all overflow-hidden flex items-center justify-center ${
              isSelected ? 'ring-2 ring-offset-1' : 'hover:bg-gray-100'
            }`}
            style={{
              left: `${left}%`,
              width: `${Math.max(width, 2)}%`,
              borderBottom: `2px solid ${color}`,
              color: color,
              '--tw-ring-color': color,
            } as React.CSSProperties}
            onClick={(e) => { e.stopPropagation(); onBlockClick(i); }}
            title={block.summary || block.text}
          >
            <span className="font-medium truncate">{label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ── Main: UnifiedTimeline ───────────────────── */

export default function UnifiedTimeline({ data, seekTo, scrubTo, highlightRange, currentTime = 0, onHoverBlock, focusedBlockIndex = null, blockMarks, highlightedBlocks }: Props) {
  const { t } = useTranslation();
  const duration = data.meta?.duration ?? 0;

  // ── Playhead hover scrub / click seek ──
  const layersRef = useRef<HTMLDivElement>(null);

  // 스크럽 모드: 데스크톱은 1초 호버 후 진입, 터치는 즉시
  const [scrubMode, setScrubMode] = useState(false);
  const scrubTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 전체 블록 복귀 시 스크럽 모드 리셋 + unmount cleanup
  useEffect(() => {
    if (focusedBlockIndex == null) {
      setScrubMode(false);
      if (scrubTimerRef.current) { clearTimeout(scrubTimerRef.current); scrubTimerRef.current = null; }
    }
    return () => {
      if (scrubTimerRef.current) { clearTimeout(scrubTimerRef.current); scrubTimerRef.current = null; }
    };
  }, [focusedBlockIndex]);

  const secFromPointer = useCallback(
    (clientX: number): number | null => {
      const el = layersRef.current;
      if (!el || duration <= 0) return null;
      const rect = el.getBoundingClientRect();
      const padLeft = 28;
      const padRight = 5;
      const usable = rect.width - padLeft - padRight;
      const x = Math.max(0, Math.min(usable, clientX - rect.left - padLeft));
      return (x / usable) * duration;
    },
    [duration],
  );

  // 호버/터치 드래그
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const isTouch = e.pointerType === 'touch';
    if (isTouch && e.buttons === 0) return;

    // 터치: 즉시 스크럽 모드 진입
    if (isTouch && !scrubMode) {
      if (scrubTimerRef.current) { clearTimeout(scrubTimerRef.current); scrubTimerRef.current = null; }
      setScrubMode(true);
    }

    // 데스크톱: 1초 타이머 시작 (아직 스크럽 모드 아니면)
    if (!isTouch && !scrubMode) {
      if (!scrubTimerRef.current) {
        scrubTimerRef.current = setTimeout(() => {
          scrubTimerRef.current = null;
          setScrubMode(true);
        }, 500);
      }
      return; // 스크럽 모드 진입 전에는 반응 없음
    }

    // 스크럽 모드 — 즉시 반응
    const sec = secFromPointer(e.clientX);
    if (sec == null) return;
    (scrubTo ?? seekTo)(sec);
    if (onHoverBlock) {
      const blocks = data.script?.blocks || [];
      const idx = blocks.findIndex((b) => b.time_range[0] <= sec && b.time_range[1] >= sec);
      if (idx >= 0) onHoverBlock(idx);
    }
  };

  // 터치 시작 — 즉시 스크럽
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') {
      if (scrubTimerRef.current) { clearTimeout(scrubTimerRef.current); scrubTimerRef.current = null; }
      setScrubMode(true);
      const sec = secFromPointer(e.clientX);
      if (sec == null) return;
      (scrubTo ?? seekTo)(sec);
      if (onHoverBlock) {
        const blocks = data.script?.blocks || [];
        const idx = blocks.findIndex((b) => b.time_range[0] <= sec && b.time_range[1] >= sec);
        if (idx >= 0) onHoverBlock(idx);
      }
    }
  };
  // 클릭: 시킹 + 재생
  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const sec = secFromPointer(e.clientX);
    if (sec != null) seekTo(sec);
  };

  // 플레이헤드 위치 계산 (Layer 영역 기준 %)
  const playheadPct = duration > 0 ? Math.max(0, Math.min(100, (currentTime / duration) * 100)) : 0;

  // 색상바/스크립트 블록 클릭 → 해당 블록을 카드 리스트에서 포커스
  const handleBlockClick = (idx: number) => {
    onHoverBlock?.(idx);
  };

  if (!data.visual?.rhythm?.attention_curve?.points?.length && !data.script?.blocks?.length) {
    return null;
  }

  return (
    <ReportSection
      title={t('timeline.title')}
      action={<span className="text-xs text-gray-400 font-mono">{formatTime(0)} — {formatTime(duration)}</span>}
    >
      {/* Layered timeline (with playhead overlay) */}
      <div
        ref={layersRef}
        data-timeline-area
        className="relative select-none cursor-ew-resize group/timeline touch-pan-y"
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerDown}
        onPointerLeave={() => {
          if (scrubTimerRef.current) { clearTimeout(scrubTimerRef.current); scrubTimerRef.current = null; }
        }}
        onClick={handleClick}
      >
        {/* Layer 1: Persuasion color bar */}
        <div className="mb-1">
          <PersuasionBar data={data} seekTo={seekTo} duration={duration} onBlockClick={handleBlockClick} blockMarks={blockMarks} highlightedBlocks={highlightedBlocks} />
        </div>

        {/* Layer 2: Attention curve with block boundaries */}
        <div className="relative mb-1 -mx-1">
          {!scrubMode && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-white/60 backdrop-blur-[1px] rounded-lg pointer-events-none">
              <span className="text-[12px] text-gray-600 font-medium flex items-center gap-1.5 text-center px-4">
                <span>👆</span>
                <span className="hidden sm:inline">타임라인에서 마우스를 올려</span>
                <span className="sm:hidden">타임라인을 탭/드래그해서</span>
                <span className="text-gray-900">해당 위치 분석</span>을 확인하세요
              </span>
            </div>
          )}
          <AttentionCurve data={data} duration={duration} highlightRange={highlightRange} />
        </div>

        {/* Layer 3: Script blocks (summary labels) */}
        <div className="mb-2">
          <ScriptBlocks
            data={data}
            duration={duration}
            onBlockClick={handleBlockClick}
            selectedBlock={null}
          />
        </div>

        {/* Playhead — 영상 재생 위치 인디케이터 */}
        {duration > 0 && (
          <div
            className="absolute top-0 bottom-0 pointer-events-none z-20"
            style={{
              left: `calc(28px + (100% - 33px) * ${playheadPct / 100})`,
            }}
          >
            <div className="w-px h-full bg-rose-500/80 shadow-[0_0_4px_rgba(244,63,94,0.5)]" />
            <div className="absolute -top-1 -left-[5px] w-2.5 h-2.5 rounded-full bg-rose-500 border-2 border-white shadow" />
            <div className="absolute -bottom-5 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-rose-500 text-white text-[9px] font-mono whitespace-nowrap">
              {formatTime(currentTime)}
            </div>
          </div>
        )}
      </div>
    </ReportSection>
  );
}
