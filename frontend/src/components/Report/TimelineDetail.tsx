import { useTranslation } from 'react-i18next';
import type { RecipeJSON } from '../../types/recipe';
import { formatTime, getBlockColor, CLAIM_TYPE_INFO } from '../../lib/recipe-utils';

interface Props {
  blockIndex: number;
  data: RecipeJSON;
  seekTo: (sec: number) => void;
  thumbnails: Record<string, string>;
  onClose: () => void;
}

function getScenesForBlock(scenes: RecipeJSON['visual']['scenes'], start: number, end: number) {
  return scenes.filter((s) => s.time_range[0] < end && s.time_range[1] > start);
}

export default function TimelineDetail({ blockIndex, data, seekTo, thumbnails, onClose }: Props) {
  const { t } = useTranslation();
  const block = data.script.blocks[blockIndex];
  if (!block) return null;

  const color = getBlockColor(blockIndex);
  const scenes = getScenesForBlock(data.visual.scenes, block.time_range[0], block.time_range[1]);

  // Find claims matching this time range
  const claims = (data.product?.claims || []).filter((c) => {
    return (c.time_range?.[0] ?? 0) < block.time_range[1] && (c.time_range?.[1] ?? 0) > block.time_range[0];
  });

  // Find block_evaluations for this block
  const blockEval = data.evaluation?.block_evaluations?.find((be) => be.block_index === blockIndex);

  return (
    <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 mt-2 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
            style={{ backgroundColor: `${color}18`, color }}
          >
            {block.persuasion_role || `블록 ${blockIndex + 1}`}
          </span>
          <span className="text-[11px] font-mono text-gray-400">
            {formatTime(block.time_range[0])}–{formatTime(block.time_range[1])}
          </span>
          {block.technique && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-50 text-indigo-600">
              {block.technique}
            </span>
          )}
        </div>
        <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-sm px-1">✕</button>
      </div>

      {/* Block summary */}
      {block.summary && (
        <p className="text-sm font-medium text-gray-800 mb-2">{block.summary}</p>
      )}

      {/* Script text */}
      <p className="text-sm text-gray-700 leading-relaxed mb-3">{block.text}</p>

      {/* Scene thumbnails */}
      {scenes.length > 0 && (
        <div className="mb-3">
          <p className="text-[10px] text-gray-400 uppercase tracking-wider mb-1.5">{t('timelineDetail.scene')}</p>
          <div className="flex gap-2 overflow-x-auto">
            {scenes.map((scene) => (
              <div key={scene.scene_id} className="shrink-0">
                <button
                  className="w-24 h-16 rounded-lg bg-gray-100 overflow-hidden hover:ring-2 hover:ring-offset-1 transition-all relative group"
                  style={{ '--tw-ring-color': color } as React.CSSProperties}
                  onClick={() => seekTo(scene.time_range[0])}
                >
                  {thumbnails[String(scene.scene_id)] ? (
                    <img src={thumbnails[String(scene.scene_id)]} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <span className="text-xs font-bold text-gray-300 flex items-center justify-center h-full">
                      {String(scene.scene_id).padStart(2, '0')}
                    </span>
                  )}
                  <span className="absolute bottom-0 inset-x-0 bg-black/50 text-[9px] text-white text-center py-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    {formatTime(scene.time_range[0])}
                  </span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Claims in this range */}
      {claims.length > 0 && (
        <div className="mb-3">
          <p className="text-[10px] text-gray-400 uppercase tracking-wider mb-1.5">{t('timelineDetail.claims')}</p>
          <div className="space-y-1">
            {claims.map((c, ci) => {
              const info = CLAIM_TYPE_INFO[c.type];
              return (
                <div key={ci} className="text-xs text-gray-600 flex items-start gap-1.5">
                  <span>{info?.icon || '📌'}</span>
                  <span>{c.claim}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Block-level coaching (P13 block_evaluations) */}
      {blockEval && blockEval.evaluations.length > 0 && (
        <div>
          <p className="text-[10px] text-gray-400 uppercase tracking-wider mb-1.5">{t('timelineDetail.coaching')}</p>
          <div className="space-y-1.5">
            {blockEval.evaluations.map((ev, ei) => (
              <div key={ei} className="text-xs bg-amber-50 rounded-lg px-2.5 py-1.5">
                <p className="text-gray-700 font-medium">{ev.point}</p>
                <p className="text-gray-600 mt-0.5">{ev.assessment}</p>
                {ev.suggestion && (
                  <p className="text-blue-700 mt-0.5">{ev.suggestion}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
