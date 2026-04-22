import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { StructureComparison, VideoSummary } from '../../lib/api';
import { Card } from '../ui/Card';

interface Props {
  structureComparison: StructureComparison;
  videos: VideoSummary[];
  mode: 'pattern' | 'benchmark';
  targetVideoId: string | null;
}

export function StructureComparisonTable({ structureComparison, videos, mode, targetVideoId }: Props) {
  const { t } = useTranslation();

  return (
    <Card padding="none" className="overflow-hidden">
      <div className="px-5 py-3 border-b border-gray-100">
        <h3 className="text-sm font-bold text-gray-900">📊 {t('cross.structure_title')}</h3>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50">
              <th className="text-left px-4 py-3 text-sm font-medium text-gray-500 w-36">
                {t('compare.item', '항목')}
              </th>
              {videos.map((video) => (
                <th
                  key={video.job_id}
                  className={`text-left px-4 py-3 text-sm font-semibold ${
                    mode === 'benchmark' && video.job_id === targetVideoId
                      ? 'bg-blue-50/50 text-blue-700'
                      : 'text-gray-700'
                  }`}
                >
                  {video.identity.name}
                  {video.is_target && ' ⭐'}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {structureComparison.items.map((item, idx) => {
              const itemLabel = t(`cross.structure_item.${item.key}`, item.label);

              return (
                <tr key={item.key} className={idx % 2 === 1 ? 'bg-gray-50/50' : ''}>
                  <td className="px-4 py-2.5 text-sm text-gray-500 font-medium">
                    {itemLabel}
                  </td>
                  {item.values.map((vv) => {
                    const isWinner = item.winner_video_id === vv.video_id && item.winner_video_id !== null;
                    const isTarget = mode === 'benchmark' && vv.video_id === targetVideoId;

                    return (
                      <td
                        key={vv.video_id}
                        className={`px-4 py-2.5 text-sm whitespace-pre-wrap ${
                          isTarget ? 'bg-blue-50/30' : ''
                        } ${isWinner ? 'text-blue-600 font-semibold' : 'text-gray-700'}`}
                      >
                        {formatStructureValue(vv.value)}
                        {isWinner && (
                          <WinnerStar reason={item.winner_reason} t={t} />
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="px-5 py-2 border-t border-gray-100">
        <p className="text-[10px] text-gray-400">{t('cross.structure_winner_note')}</p>
      </div>
    </Card>
  );
}

function formatStructureValue(val: unknown): string {
  if (val == null || val === '') return '—';
  if (typeof val === 'object') {
    // [object Object] 방지: JSON 문자열화
    try {
      return JSON.stringify(val);
    } catch {
      return '—';
    }
  }
  return String(val);
}

function WinnerStar({ reason, t }: { reason: string | null; t: (key: string, options?: Record<string, unknown>) => string }) {
  const [show, setShow] = useState(false);
  const reasonText = reason ? t(`cross.winner_reason.${reason}`, { defaultValue: reason }) : null;

  return (
    <span
      className="relative ml-1 cursor-help"
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
    >
      ★
      {show && reasonText && (
        <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 px-2 py-1 bg-gray-900 text-white text-[10px] rounded whitespace-nowrap z-50 shadow-lg">
          {reasonText}
        </span>
      )}
    </span>
  );
}
