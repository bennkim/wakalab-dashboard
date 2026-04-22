import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';

export default function OnboardingPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const JOB_ROLES = [
    { value: 'marketer', label: t('onboarding.roles.marketer') },
    { value: 'director', label: t('onboarding.roles.director') },
    { value: 'editor', label: t('onboarding.roles.editor') },
    { value: 'executive', label: t('onboarding.roles.executive') },
    { value: 'freelancer', label: t('onboarding.roles.freelancer') },
    { value: 'other', label: t('onboarding.roles.other') },
  ];

  const COMPANY_TYPES = [
    { value: 'agency', label: t('onboarding.companyTypes.agency') },
    { value: 'brand', label: t('onboarding.companyTypes.brand') },
    { value: 'mcn', label: t('onboarding.companyTypes.mcn') },
    { value: 'freelancer', label: t('onboarding.companyTypes.freelancer') },
    { value: 'other', label: t('onboarding.companyTypes.other') },
  ];

  const CATEGORIES = [
    { value: 'food', label: t('onboarding.categories.food') },
    { value: 'beauty', label: t('onboarding.categories.beauty') },
    { value: 'tech', label: t('onboarding.categories.tech') },
    { value: 'lifestyle', label: t('onboarding.categories.lifestyle') },
    { value: 'education', label: t('onboarding.categories.education') },
    { value: 'other', label: t('onboarding.categories.other') },
  ];

  const CHANNELS = [
    { value: 'instagram_ad', label: t('onboarding.channels.instagramAd') },
    { value: 'sns', label: t('onboarding.channels.sns') },
    { value: 'referral', label: t('onboarding.channels.referral') },
    { value: 'search', label: t('onboarding.channels.search') },
    { value: 'community', label: t('onboarding.channels.community') },
    { value: 'other', label: t('onboarding.channels.other') },
  ];

  const [jobRole, setJobRole] = useState('');
  const [companyType, setCompanyType] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [channel, setChannel] = useState('');
  const [submitting, setSubmitting] = useState(false);

  function toggleCategory(cat: string) {
    setCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    );
  }

  async function handleSubmit() {
    if (!user) return;
    setSubmitting(true);

    await supabase.from('user_profiles').upsert({
      user_id: user.id,
      name: user.user_metadata?.full_name || user.user_metadata?.name || null,
      job_role: jobRole || null,
      company_type: companyType || null,
      categories: categories.length > 0 ? categories : null,
      acquisition_channel: channel || null,
      onboarding_completed: true,
    }, { onConflict: 'user_id' });

    navigate('/app/analyze');
  }

  async function handleSkip() {
    if (!user) return;
    // Mark as visited but not completed
    await supabase.from('user_profiles').upsert({
      user_id: user.id,
      name: user.user_metadata?.full_name || user.user_metadata?.name || null,
      onboarding_completed: false,
    }, { onConflict: 'user_id' });

    navigate('/app/analyze');
  }

  const displayName = user?.user_metadata?.full_name || user?.user_metadata?.name || '';

  return (
    <div className="min-h-screen bg-[#fafafa] flex items-center justify-center px-4 py-12">
      <div className="max-w-lg w-full">
        {/* Logo */}
        <div className="flex items-center justify-center gap-2 mb-10">
          <img src="/wakalab-logo.svg" alt="WakaLab" className="w-6 h-6" />
          <span className="font-semibold text-base text-gray-900">WakaLab</span>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 p-8 sm:p-10">
          <h1 className="text-2xl font-bold text-gray-900 mb-1">
            {t('onboarding.welcome')}{displayName ? `, ${displayName}님` : ''}!
          </h1>
          <p className="text-sm text-gray-500 mb-8">{t('onboarding.subtitle')}</p>

          <div className="space-y-8">
            {/* Job role */}
            <fieldset>
              <legend className="text-sm font-medium text-gray-700 mb-3">{t('onboarding.jobRole')}</legend>
              <div className="space-y-2">
                {JOB_ROLES.map((role) => (
                  <label key={role.value} className="flex items-center gap-3 cursor-pointer group">
                    <input
                      type="radio"
                      name="job_role"
                      checked={jobRole === role.value}
                      onChange={() => setJobRole(role.value)}
                      className="w-4 h-4 text-gray-900 border-gray-300 focus:ring-gray-900"
                    />
                    <span className="text-sm text-gray-600 group-hover:text-gray-900 transition-colors">
                      {role.label}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            {/* Company type */}
            <fieldset>
              <legend className="text-sm font-medium text-gray-700 mb-3">{t('onboarding.companyType')}</legend>
              <div className="space-y-2">
                {COMPANY_TYPES.map((type) => (
                  <label key={type.value} className="flex items-center gap-3 cursor-pointer group">
                    <input
                      type="radio"
                      name="company_type"
                      checked={companyType === type.value}
                      onChange={() => setCompanyType(type.value)}
                      className="w-4 h-4 text-gray-900 border-gray-300 focus:ring-gray-900"
                    />
                    <span className="text-sm text-gray-600 group-hover:text-gray-900 transition-colors">
                      {type.label}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            {/* Categories */}
            <fieldset>
              <legend className="text-sm font-medium text-gray-700 mb-3">
                {t('onboarding.categories')} <span className="text-xs text-gray-400 font-normal">(복수 선택)</span>
              </legend>
              <div className="grid grid-cols-2 gap-2">
                {CATEGORIES.map((cat) => (
                  <label
                    key={cat.value}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border cursor-pointer transition-colors ${
                      categories.includes(cat.value)
                        ? 'border-gray-900 bg-gray-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={categories.includes(cat.value)}
                      onChange={() => toggleCategory(cat.value)}
                      className="w-4 h-4 text-gray-900 border-gray-300 rounded focus:ring-gray-900"
                    />
                    <span className="text-sm text-gray-600">{cat.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            {/* Acquisition channel */}
            <fieldset>
              <legend className="text-sm font-medium text-gray-700 mb-3">{t('onboarding.channel')}</legend>
              <div className="space-y-2">
                {CHANNELS.map((ch) => (
                  <label key={ch.value} className="flex items-center gap-3 cursor-pointer group">
                    <input
                      type="radio"
                      name="channel"
                      checked={channel === ch.value}
                      onChange={() => setChannel(ch.value)}
                      className="w-4 h-4 text-gray-900 border-gray-300 focus:ring-gray-900"
                    />
                    <span className="text-sm text-gray-600 group-hover:text-gray-900 transition-colors">
                      {ch.label}
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

          <div className="flex items-center gap-3 mt-10">
            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="flex-1 py-3 bg-gray-900 text-white text-sm font-medium rounded-full hover:bg-gray-800 transition-colors disabled:opacity-50"
            >
              {submitting ? t('common.saving') : t('onboarding.submit')}
            </button>
            <button
              onClick={handleSkip}
              className="px-6 py-3 text-sm text-gray-500 hover:text-gray-900 transition-colors font-medium"
            >
              {t('onboarding.skip')} →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
