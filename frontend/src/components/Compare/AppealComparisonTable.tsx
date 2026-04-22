import { useTranslation } from 'react-i18next';
import type { AppealComparison, VideoSummary } from '../../lib/api';
import { Card } from '../ui/Card';

interface Props {
  appealComparison: AppealComparison;
  videos: VideoSummary[];
  mode: 'pattern' | 'benchmark';
  targetVideoId: string | null;
}

export function AppealComparisonTable({ appealComparison, videos, mode, targetVideoId }: Props) {
  const { t } = useTranslation();

  // Filter out types where all videos are 0%
  const visibleTypes = appealComparison.by_type.filter((at) =>
    at.videos.some((v) => v.percentage > 0)
  );

  // Sort by max percentage across all videos (descending)
  const sorted = [...visibleTypes].sort((a, b) => {
    const maxA = Math.max(...a.videos.map((v) => v.percentage));
    const maxB = Math.max(...b.videos.map((v) => v.percentage));
    return maxB - maxA;
  });

  return (
    <Card padding="none" className="overflow-hidden">
      <div className="px-5 py-3 border-b border-gray-100">
        <h3 className="text-sm font-bold text-gray-900">🎯 {t('cross.appeal_title')}</h3>
      </div>

      {appealComparison.strategy_summary && (
        <div className="px-5 py-3 border-b border-gray-100">
          <p className="text-sm text-gray-700 italic">"{appealComparison.strategy_summary}"</p>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-gray-50">
              <th className="text-left px-4 py-3 text-sm font-medium text-gray-500 w-28" />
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
            {sorted.map((at) => {
              const typeLabel = t(`cross.appeal.${at.type}`, at.type_label);

              return (
                <tr key={at.type}>
                  <td className="px-4 py-3 text-sm text-gray-500 font-medium align-top">
                    {typeLabel}
                  </td>
                  {videos.map((video) => {
                    const vd = at.videos.find((v) => v.video_id === video.job_id);
                    const pct = vd?.percentage ?? 0;
                    const claim = vd?.representative_claim;
                    const isTarget = mode === 'benchmark' && video.job_id === targetVideoId;

                    return (
                      <td
                        key={video.job_id}
                        className={`px-4 py-3 align-top ${isTarget ? 'bg-blue-50/30' : ''}`}
                      >
                        {pct > 0 ? (
                          <div>
                            <div className="flex items-center gap-2 mb-1">
                              <div className="h-2 rounded-full bg-blue-500" style={{ width: `${Math.min(pct, 100)}%`, minWidth: '4px' }} />
                              <span className="text-xs text-gray-700 font-medium shrink-0">{pct}%</span>
                            </div>
                            {claim && (
                              <p className="text-[11px] text-gray-500 line-clamp-2">"{claim}"</p>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-gray-300">{t('cross.no_data')}</span>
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

      {sorted.length === 0 && (
        <div className="p-8 text-center text-sm text-gray-500">
          {t('cross.no_data')}
        </div>
      )}
    </Card>
  );
}
