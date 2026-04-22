import { useState } from 'react';
import { Check, Building2, Code2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { logProInterest } from '../../lib/api';
import { useScrollReveal } from '../../hooks/useScrollReveal';

interface PlanFeature {
  text: string;
  included: boolean;
  note?: string;
}

export default function PricingSection() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [proClicked, setProClicked] = useState(false);
  const { ref, visible } = useScrollReveal();
  const { t } = useTranslation();

  const freePlan: PlanFeature[] = [
    { text: t('pricing.free_analysis'), included: true },
    { text: t('pricing.free_compare'), included: true },
    { text: t('pricing.free_library'), included: true },
    { text: t('pricing.free_radar'), included: true },
    { text: t('pricing.free_guide'), included: true },
    { text: t('pricing.free_script'), included: true },
    { text: t('pricing.free_export'), included: true, note: t('pricing.free_export_note') },
  ];

  const proPlan: PlanFeature[] = [
    { text: t('pricing.pro_analysis'), included: true },
    { text: t('pricing.pro_compare'), included: true },
    { text: t('pricing.pro_library'), included: true },
    { text: t('pricing.pro_radar'), included: true },
    { text: t('pricing.pro_guide'), included: true },
    { text: t('pricing.pro_script'), included: true },
    { text: t('pricing.pro_export'), included: true, note: t('pricing.pro_export_note') },
  ];

  async function handleProInterest() {
    setProClicked(true);
    try {
      await logProInterest('landing_pricing', 'pro');
    } catch {
      // non-blocking
    }
  }

  function handleFreeStart() {
    navigate(user ? '/app/analyze' : '/login');
  }

  return (
    <section id="pricing" className="py-20 sm:py-28 bg-white">
      <div className="max-w-6xl mx-auto px-6" ref={ref}>
        <div
          className={`text-center mb-14 transition-all duration-700 ${
            visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
          }`}
        >
          <span className="text-xs font-medium tracking-widest uppercase text-gray-400">
            Pricing
          </span>
          <h2 className="mt-3 text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight">
            {t('pricing.title')}
          </h2>
        </div>

        <div
          className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 transition-all duration-700 delay-200 ${
            visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
          }`}
        >
          {/* Free */}
          <div className="rounded-2xl border border-gray-200 bg-white p-6 flex flex-col">
            <h3 className="text-lg font-bold text-gray-900">Free</h3>
            <div className="mt-2">
              <span className="text-2xl font-bold text-gray-900">₩0</span>
            </div>
            <p className="mt-1.5 text-xs text-gray-500">{t('pricing.free_beta')}</p>

            <ul className="mt-6 space-y-2.5">
              {freePlan.map((f, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-gray-600">
                  <Check className="w-3.5 h-3.5 text-gray-400 mt-0.5 flex-shrink-0" />
                  <span>
                    {f.text}
                    {f.note && <span className="text-xs text-gray-400 ml-1">({f.note})</span>}
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-auto" />
            <button
              onClick={handleFreeStart}
              className="mt-6 w-full py-2.5 bg-gray-100 text-gray-900 text-sm font-medium rounded-full hover:bg-gray-200 transition-colors"
            >
              {t('pricing.free_cta')}
            </button>
          </div>

          {/* Pro */}
          <div className="rounded-2xl border-2 border-gray-900 bg-white p-6 relative flex flex-col">
            <span className="absolute -top-3 left-5 px-3 py-0.5 bg-gray-900 text-white text-[10px] font-medium tracking-wide uppercase rounded-full">
              Recommended
            </span>

            <h3 className="text-lg font-bold text-gray-900">Pro</h3>
            <div className="mt-2">
              <span className="text-sm font-medium text-gray-500">{t('pricing.pro_preparing')}</span>
            </div>
            <p className="mt-1.5 text-xs text-gray-500">{t('pricing.pro_desc')}</p>

            <ul className="mt-6 space-y-2.5">
              {proPlan.map((f, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-gray-600">
                  <Check className="w-3.5 h-3.5 text-gray-900 mt-0.5 flex-shrink-0" />
                  <span>
                    {f.text}
                    {f.note && <span className="text-xs text-gray-400 ml-1">({f.note})</span>}
                  </span>
                </li>
              ))}
            </ul>

            <div className="mt-auto" />
            {proClicked ? (
              <div className="mt-6 w-full py-2.5 bg-green-50 text-green-700 text-sm font-medium rounded-full text-center">
                {t('pricing.pro_notified')}
              </div>
            ) : (
              <button
                onClick={handleProInterest}
                className="mt-6 w-full py-2.5 bg-gray-900 text-white text-sm font-medium rounded-full hover:bg-gray-800 transition-colors"
              >
                {t('pricing.pro_notify')}
              </button>
            )}
          </div>

          {/* Enterprise */}
          <div className="rounded-2xl border border-gray-200 bg-white p-6 flex flex-col">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 bg-gray-100 rounded-lg flex items-center justify-center">
                <Building2 className="w-4 h-4 text-gray-600" />
              </div>
              <h3 className="text-lg font-bold text-gray-900">Enterprise</h3>
            </div>
            <p className="text-xs text-gray-500">{t('pricing.ent_desc')}</p>

            <ul className="mt-6 space-y-2.5 text-sm text-gray-600">
              <li className="flex items-start gap-2">
                <Check className="w-3.5 h-3.5 text-gray-400 mt-0.5 flex-shrink-0" />
                {t('pricing.ent_unlimited')}
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-3.5 h-3.5 text-gray-400 mt-0.5 flex-shrink-0" />
                {t('pricing.ent_team')}
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-3.5 h-3.5 text-gray-400 mt-0.5 flex-shrink-0" />
                {t('pricing.ent_benchmark')}
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-3.5 h-3.5 text-gray-400 mt-0.5 flex-shrink-0" />
                {t('pricing.ent_template')}
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-3.5 h-3.5 text-gray-400 mt-0.5 flex-shrink-0" />
                {t('pricing.ent_manager')}
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-3.5 h-3.5 text-gray-400 mt-0.5 flex-shrink-0" />
                {t('pricing.ent_radar')}
              </li>
            </ul>

            <div className="mt-auto" />
            <button
              onClick={() => navigate('/contact?type=enterprise')}
              className="mt-6 w-full py-2.5 bg-gray-900 text-white text-sm font-medium rounded-full hover:bg-gray-800 transition-colors"
            >
              {t('pricing.ent_cta')}
            </button>
          </div>

          {/* API */}
          <div className="rounded-2xl border border-gray-200 bg-white p-6 flex flex-col">
            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 bg-gray-100 rounded-lg flex items-center justify-center">
                <Code2 className="w-4 h-4 text-gray-600" />
              </div>
              <h3 className="text-lg font-bold text-gray-900">API</h3>
            </div>
            <p className="text-xs text-gray-500">{t('pricing.api_desc')}</p>

            <ul className="mt-6 space-y-2.5 text-sm text-gray-600">
              <li className="flex items-start gap-2">
                <Check className="w-3.5 h-3.5 text-gray-400 mt-0.5 flex-shrink-0" />
                {t('pricing.api_structure')}
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-3.5 h-3.5 text-gray-400 mt-0.5 flex-shrink-0" />
                {t('pricing.api_compare')}
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-3.5 h-3.5 text-gray-400 mt-0.5 flex-shrink-0" />
                {t('pricing.api_dna')}
              </li>
              <li className="flex items-start gap-2">
                <Check className="w-3.5 h-3.5 text-gray-400 mt-0.5 flex-shrink-0" />
                {t('pricing.api_custom')}
              </li>
            </ul>

            <div className="mt-auto" />
            <p className="mt-4 text-[11px] text-gray-400">
              {t('pricing.api_usecase')}
            </p>
            <button
              onClick={() => navigate('/contact?type=api')}
              className="mt-4 w-full py-2.5 bg-gray-900 text-white text-sm font-medium rounded-full hover:bg-gray-800 transition-colors"
            >
              {t('pricing.api_cta')}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
