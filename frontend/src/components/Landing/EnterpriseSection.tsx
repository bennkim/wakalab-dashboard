import { Building2, Code2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useScrollReveal } from '../../hooks/useScrollReveal';

export default function EnterpriseSection() {
  const { ref, visible } = useScrollReveal();
  const navigate = useNavigate();
  const { t } = useTranslation();

  return (
    <section className="py-20 sm:py-28 bg-gray-50">
      <div className="max-w-4xl mx-auto px-6" ref={ref}>
        <div
          className={`text-center mb-14 transition-all duration-700 ${
            visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
          }`}
        >
          <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight">
            {t('enterprise.title')}
          </h2>
        </div>

        <div
          className={`grid grid-cols-1 md:grid-cols-2 gap-6 transition-all duration-700 delay-200 ${
            visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
          }`}
        >
          {/* Enterprise */}
          <div className="rounded-2xl border border-gray-200 bg-white p-8">
            <div className="w-10 h-10 bg-gray-100 rounded-xl flex items-center justify-center mb-4">
              <Building2 className="w-5 h-5 text-gray-600" />
            </div>
            <h3 className="text-xl font-bold text-gray-900">Enterprise</h3>
            <p className="mt-1 text-sm font-medium text-gray-500">
              {t('enterprise.subtitle')}
            </p>
            <p className="mt-4 text-sm text-gray-500 leading-relaxed">
              {t('enterprise.description')}
            </p>

            <ul className="mt-6 space-y-2.5 text-sm text-gray-600">
              <li className="flex items-start gap-2">
                <span className="text-gray-400 mt-0.5">•</span>
                {t('enterprise.unlimited')}
              </li>
              <li className="flex items-start gap-2">
                <span className="text-gray-400 mt-0.5">•</span>
                {t('enterprise.team_manage')}
              </li>
              <li className="flex items-start gap-2">
                <span className="text-gray-400 mt-0.5">•</span>
                {t('enterprise.benchmark')}
              </li>
              <li className="flex items-start gap-2">
                <span className="text-gray-400 mt-0.5">•</span>
                {t('enterprise.custom_template')}
              </li>
              <li className="flex items-start gap-2">
                <span className="text-gray-400 mt-0.5">•</span>
                {t('enterprise.dedicated_manager')}
              </li>
              <li className="flex items-start gap-2">
                <span className="text-gray-400 mt-0.5">•</span>
                {t('enterprise.radar_unlimited')}
              </li>
            </ul>

            <button
              onClick={() => navigate('/contact?type=enterprise')}
              className="mt-8 w-full py-3 bg-gray-900 text-white text-sm font-medium rounded-full hover:bg-gray-800 transition-colors"
            >
              {t('enterprise.cta')}
            </button>
          </div>

          {/* API */}
          <div className="rounded-2xl border border-gray-200 bg-white p-8">
            <div className="w-10 h-10 bg-gray-100 rounded-xl flex items-center justify-center mb-4">
              <Code2 className="w-5 h-5 text-gray-600" />
            </div>
            <h3 className="text-xl font-bold text-gray-900">API</h3>
            <p className="mt-1 text-sm font-medium text-gray-500">
              {t('enterprise.api_subtitle')}
            </p>
            <p className="mt-4 text-sm text-gray-500 leading-relaxed">
              {t('enterprise.api_description')}
            </p>

            <div className="mt-6">
              <p className="text-xs font-medium text-gray-400 uppercase tracking-wider mb-2.5">{t('enterprise.api_label')}</p>
              <ul className="space-y-2.5 text-sm text-gray-600">
                <li className="flex items-start gap-2">
                  <span className="text-gray-400 mt-0.5">•</span>
                  {t('enterprise.api_structure')}
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-gray-400 mt-0.5">•</span>
                  {t('enterprise.api_compare')}
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-gray-400 mt-0.5">•</span>
                  {t('enterprise.api_dna')}
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-gray-400 mt-0.5">•</span>
                  {t('enterprise.api_custom')}
                </li>
              </ul>
            </div>

            <p className="mt-5 text-xs text-gray-400">
              {t('enterprise.api_usecase')}
            </p>

            <button
              onClick={() => navigate('/contact?type=api')}
              className="mt-6 w-full py-3 bg-gray-900 text-white text-sm font-medium rounded-full hover:bg-gray-800 transition-colors"
            >
              {t('enterprise.api_cta')}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
