import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { CrossAnalysisJSON } from '../../lib/api';
import { Card } from '../ui/Card';

interface Props {
  data: CrossAnalysisJSON;
}

export function CrossReportHeader({ data }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const modeIcon = data.mode === 'pattern' ? '🔍' : '📊';
  const modeLabel = data.mode === 'pattern' ? t('cross.mode_pattern') : t('cross.mode_benchmark');

  const targetVideo = data.videos.find((v) => v.is_target);

  return (
    <Card padding="md">
      <h2 className="text-lg font-bold text-gray-900 mb-1">
        🔀 {t('cross.report_title')}
      </h2>
      <p className="text-sm text-gray-700 mb-4">
        {modeIcon} {modeLabel} · {t('cross.video_count', { count: data.videos.length })}
        {data.mode === 'benchmark' && targetVideo && (
          <> · {t('cross.target_label')}: {targetVideo.identity.name}</>
        )}
      </p>

      <div className="flex gap-3 overflow-x-auto">
        {data.videos.map((video) => (
          <button
            key={video.job_id}
            onClick={() => navigate(`/app/results/${video.job_id}`)}
            className={`shrink-0 w-40 rounded-xl border p-3 text-left transition-colors hover:bg-gray-50 ${
              video.is_target ? 'border-blue-300 bg-blue-50/50' : 'border-gray-200'
            }`}
          >
            <div className="w-full aspect-[9/16] bg-gray-100 rounded-lg mb-2 flex items-center justify-center text-gray-300 text-xl overflow-hidden">
              {video.thumbnail_url && !video.thumbnail_url.startsWith('thumbnails/') ? (
                <img
                  src={video.thumbnail_url}
                  alt=""
                  className="w-full h-full object-contain bg-black"
                  onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                />
              ) : (
                <span className="text-2xl">{video.identity.name?.charAt(0) || '📱'}</span>
              )}
            </div>
            <p className="text-xs font-medium text-gray-900 truncate">
              {video.is_target && '⭐ '}
              {video.identity.name}
            </p>
            <p className="text-[10px] text-gray-500 truncate">
              {video.identity.brand && `${video.identity.brand} · `}
              {video.identity.category_ko}
            </p>
            <p className="text-[10px] text-gray-400">
              {video.meta.duration}{t('common.seconds')} · {video.identity.platform}
            </p>
            {video.is_target && (
              <span className="inline-block mt-1 text-[10px] font-medium text-blue-600">
                {t('cross.target_label')}
              </span>
            )}
          </button>
        ))}
      </div>
    </Card>
  );
}
