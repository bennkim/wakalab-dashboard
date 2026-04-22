import { useState, useCallback } from 'react';
import type { RecipeJSON } from '../../../types/recipe';
import UnifiedTimeline from '../UnifiedTimeline';
import BlockCards from '../BlockCards';
import EditingRhythmCard from '../EditingRhythmCard';

interface Props {
  data: RecipeJSON;
  seekTo: (sec: number) => void;
  thumbnails: Record<string, string>;
}

export default function TabTimeline({ data, seekTo, thumbnails }: Props) {
  const [activeBlockIndex, setActiveBlockIndex] = useState<number | null>(null);
  const [highlightRange, setHighlightRange] = useState<[number, number] | null>(null);

  const blocks = data.script?.blocks || [];

  /** 타임라인 구간 클릭 → 해당 블록 카드로 스크롤 */
  const handleTimelineSceneClick = useCallback(
    (sceneId: number) => {
      // 씬 ID로부터 해당 블록 찾기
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

  /** 블록 카드 시간 클릭 → 타임라인 하이라이트 */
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
    <div className="space-y-3">
      <UnifiedTimeline
        data={data}
        seekTo={seekTo}
        thumbnails={thumbnails}
        highlightRange={highlightRange}
        onSceneClick={handleTimelineSceneClick}
      />
      <BlockCards
        data={data}
        seekTo={seekTo}
        thumbnails={thumbnails}
        activeBlockIndex={activeBlockIndex}
        onBlockTimeClick={handleBlockTimeClick}
      />
      <EditingRhythmCard data={data} />
    </div>
  );
}
