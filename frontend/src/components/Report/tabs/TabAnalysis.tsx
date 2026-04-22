import { useState, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { RecipeJSON } from '../../../types/recipe';
import UnifiedTimeline from '../UnifiedTimeline';
import BlockCards, { buildBlockDataList } from '../BlockCards';
import ClaimFlowSection from '../ClaimFlowSection';

interface Props {
  data: RecipeJSON;
  seekTo: (sec: number) => void;
  scrubTo?: (sec: number) => void;
  thumbnails: Record<string, string>;
  currentTime?: number;
  hoverBlockIndex?: number | null;
  setHoverBlockIndex?: (idx: number | null) => void;
  isPlaying?: boolean;
  pauseVideo?: () => void;
  playRange?: (start: number, end: number) => void;
}

export default function TabAnalysis({ data, seekTo, scrubTo, thumbnails, currentTime, hoverBlockIndex = null, setHoverBlockIndex, isPlaying, pauseVideo, playRange }: Props) {
  const { i18n } = useTranslation();
  const lang = i18n.language;

  // ── Timeline state ──
  const [activeBlockIndex, setActiveBlockIndex] = useState<number | null>(null);
  const [highlightRange, setHighlightRange] = useState<[number, number] | null>(null);
  const [appealHighlightBlocks, setAppealHighlightBlocks] = useState<number[]>([]);

  const blocks = data.script?.blocks || [];

  // 타임라인 블록 마커: strength/improvement 보유 여부
  const blockMarks = useMemo(() => {
    const list = buildBlockDataList(data, thumbnails);
    return list.map((bd) => ({
      hasStrength: bd.strengths.length > 0,
      hasImprovement: bd.improvements.length > 0,
    }));
  }, [data, thumbnails]);

  const handleTimelineSceneClick = useCallback(
    (sceneId: number) => {
      const scenes = data.visual?.scenes || [];
      const scene = scenes.find((s) => s.scene_id === sceneId);
      if (!scene) return;
      const [sStart, sEnd] = scene.time_range;
      const blockIdx = blocks.findIndex(
        (b) => b.time_range[0] < sEnd && b.time_range[1] > sStart,
      );
      if (blockIdx >= 0) setActiveBlockIndex(blockIdx);
    },
    [blocks, data.visual?.scenes],
  );

  const handleBlockTimeClick = useCallback(
    (start: number, end: number) => {
      setHighlightRange([start, end]);
      seekTo(start);
      const blockIdx = blocks.findIndex(
        (b) => b.time_range[0] <= start && b.time_range[1] >= end,
      );
      if (blockIdx >= 0) setActiveBlockIndex(blockIdx);
    },
    [blocks, seekTo],
  );

  return (
    <div className="report-content space-y-4 pb-28 lg:pb-4">
      <UnifiedTimeline
        data={data}
        seekTo={seekTo}
        scrubTo={scrubTo}
        thumbnails={thumbnails}
        highlightRange={highlightRange}
        onSceneClick={handleTimelineSceneClick}
        currentTime={currentTime}
        onHoverBlock={(idx) => setHoverBlockIndex?.(idx)}
        focusedBlockIndex={hoverBlockIndex}
        blockMarks={blockMarks}
        highlightedBlocks={hoverBlockIndex == null ? appealHighlightBlocks : undefined}
      />

      {hoverBlockIndex == null && <ClaimFlowSection data={data} lang={lang} onHighlightBlocks={setAppealHighlightBlocks} playRange={playRange} />}

      {/* BlockCards (coaching 데이터 포함) */}
      <BlockCards
        data={data}
        seekTo={seekTo}
        thumbnails={thumbnails}
        activeBlockIndex={activeBlockIndex}
        onBlockTimeClick={handleBlockTimeClick}
        focusedBlockIndex={hoverBlockIndex}
        isPlaying={isPlaying}
        pauseVideo={pauseVideo}
        playRange={playRange}
      />


    </div>
  );
}
