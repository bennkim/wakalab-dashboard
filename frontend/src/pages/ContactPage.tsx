import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Mail, Clock, CheckCircle2 } from 'lucide-react';
import { api } from '../lib/api';
import SEOHead from '../components/SEOHead';

/* interestOptions moved inside component for i18n */

interface FormData {
  interest_type: string;
  company_name: string;
  contact_name: string;
  email: string;
  job_title: string;
  phone: string;
  message: string;
}

export default function ContactPage() {
  const { t } = useTranslation();
  const [searchParams] = useSearchParams();
  const typeParam = searchParams.get('type') || '';

  const interestOptions = [
    { value: 'pro', label: t('contact.optionPro', 'WakaLab Pro (개인/팀)') },
    { value: 'enterprise', label: t('contact.optionEnterprise', 'Enterprise (기업 도입)') },
    { value: 'api', label: t('contact.optionApi', 'API 연동') },
    { value: 'partnership', label: t('contact.optionPartnership', '파트너십 / 제휴') },
    { value: 'other', label: t('contact.optionOther', '기타') },
  ] as const;
  const sourceParam = searchParams.get('source') || 'nav';

  const [form, setForm] = useState<FormData>({
    interest_type: interestOptions.some((o) => o.value === typeParam) ? typeParam : '',
    company_name: '',
    contact_name: '',
    email: '',
    job_title: '',
    phone: '',
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  function update(field: keyof FormData, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }));
    setError('');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.interest_type || !form.company_name || !form.contact_name || !form.email || !form.message) {
      setError(t('contact.requiredError', '필수 항목을 모두 입력해주세요.'));
      return;
    }
    setSubmitting(true);
    setError('');

    try {
      await api.post('/contact', {
        ...form,
        job_title: form.job_title || null,
        phone: form.phone || null,
        source: typeParam ? `landing_${typeParam}` : sourceParam,
      });
      setSubmitted(true);
    } catch {
      setError(t('contact.submitError', '문의 전송에 실패했습니다. 잠시 후 다시 시도해주세요.'));
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div className="min-h-[calc(100vh-8rem)] flex items-center justify-center px-4">
        <SEOHead page="contact" />
        <div className="max-w-md w-full text-center">
          <div className="w-14 h-14 bg-green-50 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <CheckCircle2 className="w-7 h-7 text-green-600" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">{t('contact.submitted', '문의가 접수되었습니다')}</h1>
          <p className="text-gray-500 text-sm">
            {t('contact.submittedDesc', '24시간 내 회신드리겠습니다.')}
            <br />
            {t('contact.thanks', '감사합니다.')}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="py-8 px-4">
      <SEOHead page="contact" />
      <div className="max-w-2xl mx-auto">
        <h1 className="text-2xl font-bold text-gray-900 mb-2">{t('contact.title', '문의하기')}</h1>
        <p className="text-gray-500 text-sm leading-relaxed mb-1">
          {t('contact.subtitle', 'WakaLab 도입이나 API 연동에 대해 궁금한 점이 있으시면 편하게 문의주세요.')}
        </p>
        <div className="flex items-center gap-4 text-xs text-gray-400 mb-8">
          <span className="flex items-center gap-1"><Mail className="w-3 h-3" /> contact@crabs.ai</span>
          <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {t('contact.hours', '평일 10:00-18:00 · 24시간 내 회신')}</span>
        </div>

        <div>
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Interest type */}
              <fieldset>
                <legend className="text-sm font-medium text-gray-700 mb-3">
                  {t('contact.interestService', '관심 서비스')} <span className="text-red-500">*</span>
                </legend>
                <div className="space-y-2">
                  {interestOptions.map((opt) => (
                    <label key={opt.value} className="flex items-center gap-3 cursor-pointer group">
                      <input
                        type="radio"
                        name="interest_type"
                        value={opt.value}
                        checked={form.interest_type === opt.value}
                        onChange={() => update('interest_type', opt.value)}
                        className="w-4 h-4 text-gray-900 border-gray-300 focus:ring-gray-900"
                      />
                      <span className="text-sm text-gray-600 group-hover:text-gray-900 transition-colors">
                        {opt.label}
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>

              {/* Text fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    {t('contact.company', '회사명')} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.company_name}
                    onChange={(e) => update('company_name', e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10 focus:border-gray-400 transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    {t('contact.name', '이름')} <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.contact_name}
                    onChange={(e) => update('contact_name', e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10 focus:border-gray-400 transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  {t('contact.email', '이메일')} <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => update('email', e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10 focus:border-gray-400 transition-colors"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">{t('contact.jobTitle', '직함')}</label>
                  <input
                    type="text"
                    value={form.job_title}
                    onChange={(e) => update('job_title', e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10 focus:border-gray-400 transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">{t('contact.phone', '연락처')}</label>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(e) => update('phone', e.target.value)}
                    className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10 focus:border-gray-400 transition-colors"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">
                  {t('contact.message', '문의 내용')} <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={5}
                  value={form.message}
                  onChange={(e) => update('message', e.target.value)}
                  className="w-full px-3.5 py-2.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10 focus:border-gray-400 transition-colors resize-none"
                />
              </div>

              {error && <p className="text-sm text-red-600">{error}</p>}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 bg-gray-900 text-white text-sm font-medium rounded-full hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? t('contact.submitting', '전송 중...') : t('contact.submit', '문의하기')}
              </button>
            </form>
          </div>
      </div>
    </div>
  );
}
