import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Gift, X } from 'lucide-react';
import { completeExtraInfo } from '../lib/api';
import { showToast } from '../hooks/useToast';

const STORAGE_KEY = 'wakalab_extra_info_shown_count';
const MAX_SHOW_COUNT = 3;

interface ExtraInfoFormProps {
  onDone: () => void;
}

export default function ExtraInfoForm({ onDone }: ExtraInfoFormProps) {
  const { t } = useTranslation();
  const [companyName, setCompanyName] = useState('');
  const [monthlyVideo, setMonthlyVideo] = useState('');
  const [teamSize, setTeamSize] = useState('');
  const [features, setFeatures] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [visible, setVisible] = useState(false);

  const MONTHLY_VIDEO_OPTIONS = [
    { value: '1_5', label: t('extraInfo.monthlyOptions.1_5') },
    { value: '6_20', label: t('extraInfo.monthlyOptions.6_20') },
    { value: '21_50', label: t('extraInfo.monthlyOptions.21_50') },
    { value: '50_plus', label: t('extraInfo.monthlyOptions.50_plus') },
  ];

  const TEAM_SIZE_OPTIONS = [
    { value: 'solo', label: t('extraInfo.teamOptions.solo') },
    { value: '2_5', label: t('extraInfo.teamOptions.2_5') },
    { value: '6_15', label: t('extraInfo.teamOptions.6_15') },
    { value: '16_plus', label: t('extraInfo.teamOptions.16_plus') },
  ];

  const INTERESTED_FEATURES = [
    { value: 'analyze', label: t('extraInfo.featureOptions.analyze') },
    { value: 'compare', label: t('extraInfo.featureOptions.compare') },
    { value: 'radar', label: t('extraInfo.featureOptions.radar') },
    { value: 'guide', label: t('extraInfo.featureOptions.guide') },
    { value: 'insight', label: t('extraInfo.featureOptions.insight') },
  ];

  useEffect(() => {
    const count = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10);
    if (count < MAX_SHOW_COUNT) {
      setVisible(true);
      localStorage.setItem(STORAGE_KEY, String(count + 1));
    }
  }, []);

  function toggleFeature(f: string) {
    setFeatures((prev) =>
      prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f],
    );
  }

  async function handleSubmit() {
    setSubmitting(true);
    try {
      const resp = await completeExtraInfo({
        company_name: companyName || null,
        monthly_video_count: monthlyVideo || null,
        team_size: teamSize || null,
        interested_features: features,
      });
      if (resp.bonus && Object.keys(resp.bonus).length > 0) {
        showToast('🎁', 'success');
      }
      localStorage.setItem(STORAGE_KEY, String(MAX_SHOW_COUNT));
      onDone();
    } catch {
      showToast(t('analyze.error_generic'), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  function handleDismiss() {
    setVisible(false);
    onDone();
  }

  if (!visible) return null;

  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm mt-4">
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-2">
          <Gift className="w-5 h-5 text-emerald-500" />
          <h3 className="text-sm font-bold text-gray-900">{t('extraInfo.title')}</h3>
        </div>
        <button onClick={handleDismiss} className="p-1 text-gray-400 hover:text-gray-600">
          <X className="w-4 h-4" />
        </button>
      </div>
      <p className="text-xs text-gray-500 mb-5">
        {t('extraInfo.desc')}
      </p>

      <div className="space-y-4">
        <div>
          <label className="text-xs font-medium text-gray-600 mb-1 block">{t('extraInfo.companyName')}</label>
          <input
            type="text"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder={t('extraInfo.companyNamePlaceholder')}
            className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-200"
          />
        </div>

        <div>
          <label className="text-xs font-medium text-gray-600 mb-2 block">{t('extraInfo.monthlyVideo')}</label>
          <div className="grid grid-cols-2 gap-2">
            {MONTHLY_VIDEO_OPTIONS.map((opt) => (
              <label
                key={opt.value}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer text-sm transition-colors ${
                  monthlyVideo === opt.value ? 'border-gray-900 bg-gray-50' : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <input
                  type="radio"
                  name="monthly_video"
                  checked={monthlyVideo === opt.value}
                  onChange={() => setMonthlyVideo(opt.value)}
                  className="w-3.5 h-3.5 text-gray-900 border-gray-300 focus:ring-gray-900"
                />
                <span className="text-gray-600">{opt.label}</span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <label className="text-xs font-medium text-gray-600 mb-2 block">{t('extraInfo.teamSize')}</label>
          <div className="grid grid-cols-2 gap-2">
            {TEAM_SIZE_OPTIONS.map((opt) => (
              <label
                key={opt.value}
                className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer text-sm transition-colors ${
                  teamSize === opt.value ? 'border-gray-900 bg-gray-50' : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <input
                  type="radio"
                  name="team_size"
                  checked={teamSize === opt.value}
                  onChange={() => setTeamSize(opt.value)}
                  className="w-3.5 h-3.5 text-gray-900 border-gray-300 focus:ring-gray-900"
                />
                <span className="text-gray-600">{opt.label}</span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <label className="text-xs font-medium text-gray-600 mb-2 block">
            {t('extraInfo.interestedFeatures')}
          </label>
          <div className="flex flex-wrap gap-2">
            {INTERESTED_FEATURES.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => toggleFeature(f.value)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
                  features.includes(f.value)
                    ? 'border-gray-900 bg-gray-900 text-white'
                    : 'border-gray-200 text-gray-600 hover:border-gray-300'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3 mt-6">
        <button
          onClick={handleSubmit}
          disabled={submitting}
          className="flex-1 py-2.5 bg-gray-900 text-white text-sm font-medium rounded-full hover:bg-gray-800 transition-colors disabled:opacity-50"
        >
          {submitting ? t('common.saving') : t('extraInfo.submit')}
        </button>
        <button
          onClick={handleDismiss}
          className="px-4 py-2.5 text-xs text-gray-500 hover:text-gray-900 transition-colors"
        >
          {t('extraInfo.later')}
        </button>
      </div>
    </div>
  );
}
