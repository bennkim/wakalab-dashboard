import { useTranslation } from 'react-i18next';
import type { RecipeJSON } from '../../types/recipe';

interface Props {
  data: RecipeJSON;
}

export default function MetaInfoCard({ data }: Props) {
  const { t } = useTranslation();
  const meta = data.meta;

  const audioItems: string[] = [];
  if (meta.audio) {
    audioItems.push(
      meta.audio.voice_type && meta.audio.voice_type !== 'none'
        ? `🎙️ ${t('report.detail.voicePresent')}`
        : `🎙️ ${t('report.detail.voiceAbsent')}`,
    );
    audioItems.push(
      meta.audio.music_present
        ? `🎵 ${t('report.detail.musicPresent')}`
        : `🎵 ${t('report.detail.musicAbsent')}`,
    );
  }

  return (
    <div className="space-y-2.5">
      {audioItems.length > 0 && (
        <InfoRow
          label={t('report.detail.audioConfig')}
          value={audioItems.join(' · ')}
        />
      )}
      <InfoRow
        label={t('report.detail.humanPresence')}
        value={(meta.human_presence && typeof meta.human_presence === 'object' ? meta.human_presence.has_face : !!meta.human_presence) ? t('report.detail.humanYes') : t('report.detail.humanNo')}
      />
      <InfoRow
        label={t('report.detail.aspectRatio')}
        value={meta.aspect_ratio || '—'}
      />
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="text-xs text-gray-400 shrink-0 w-20">{label}</span>
      <span className="text-sm text-gray-700">{value}</span>
    </div>
  );
}
