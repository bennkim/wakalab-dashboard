import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Check } from 'lucide-react';
import { WakaLabLogo } from './ui/WakaLabLogo';
import { useAuth } from '../contexts/AuthContext';
import { completeOnboarding } from '../lib/api';
import { showToast } from '../hooks/useToast';
import { Dialog, DialogContent } from './ui/dialog';

interface OnboardingModalProps {
  onClose: () => void;
}

const JOB_ROLES = [
  { value: 'ae_marketer', label: '마케터' },
  { value: 'designer', label: '디자이너' },
  { value: 'planner', label: '기획자' },
  { value: 'ceo', label: '대표' },
  { value: 'freelancer', label: '프리랜서' },
  { value: 'other', label: '기타' },
];

const COMPANY_TYPES = [
  { value: 'agency', label: '대행사' },
  { value: 'brand', label: '브랜드' },
  { value: 'studio', label: '스튜디오' },
  { value: 'individual', label: '1인 크리에이터' },
  { value: 'other', label: '기타' },
];

const CATEGORIES = [
  { value: 'food', label: '식품' },
  { value: 'beauty', label: '뷰티' },
  { value: 'fashion', label: '패션' },
  { value: 'electronics', label: '가전/전자' },
  { value: 'living', label: '생활/리빙' },
  { value: 'health', label: '건강/기능식품' },
  { value: 'pet', label: '반려동물' },
  { value: 'kids', label: '유아/키즈' },
  { value: 'other', label: '기타' },
];

const CHANNELS = [
  { value: 'search', label: '검색' },
  { value: 'sns', label: 'SNS' },
  { value: 'referral', label: '지인 추천' },
  { value: 'ad', label: '광고' },
  { value: 'community', label: '커뮤니티' },
  { value: 'other', label: '기타' },
];

export default function OnboardingModal({ onClose }: OnboardingModalProps) {
  const { t } = useTranslation();
  const { user } = useAuth();

  const [step, setStep] = useState(0);
  const [jobRole, setJobRole] = useState('');
  const [companyType, setCompanyType] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [channel, setChannel] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const displayName = user?.user_metadata?.full_name || user?.user_metadata?.name || '';

  function toggleCategory(cat: string) {
    setCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    );
  }

  const STEPS = [
    {
      key: 'role',
      title: '어떤 일을 하고 계신가요?',
      subtitle: '맞춤 분석을 위해 알려주세요',
      canNext: !!jobRole,
      itemCount: JOB_ROLES.length,
    },
    {
      key: 'company',
      title: '어떤 유형의 회사에서 일하고 계신가요?',
      subtitle: '비즈니스에 맞는 인사이트를 제공해드릴게요',
      canNext: !!companyType,
      itemCount: COMPANY_TYPES.length,
    },
    {
      key: 'category',
      title: '주로 다루시는 카테고리를 알려주세요',
      subtitle: '관련 영상 트렌드를 우선 추천해드릴게요',
      canNext: categories.length > 0,
      itemCount: Math.ceil(CATEGORIES.length / 2), // 2열이라 절반 높이
    },
    {
      key: 'channel',
      title: '와카랩을 어떻게 알게 되셨나요?',
      subtitle: '더 나은 서비스를 만드는 데 참고할게요',
      canNext: !!channel,
      itemCount: CHANNELS.length,
    },
  ];

  const current = STEPS[step]!;
  const isLast = step === STEPS.length - 1;

  async function handleSubmit() {
    if (!user) return;
    setSubmitting(true);
    try {
      const resp = await completeOnboarding({
        job_role: jobRole || null,
        company_type: companyType || null,
        categories,
        acquisition_channel: channel || null,
      });
      if (resp.bonus && Object.keys(resp.bonus).length > 0) {
        showToast('🎁', 'success');
      }
      onClose();
    } catch {
      showToast(t('analyze.error_generic'), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  function handleNext() {
    if (isLast) {
      handleSubmit();
    } else {
      setStep(step + 1);
    }
  }

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-md p-0 overflow-hidden">
        {/* Progress bar */}
        <div className="h-1 bg-gray-100">
          <div
            className="h-full bg-gray-900 transition-all duration-500"
            style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
          />
        </div>

        <div className="p-8 sm:p-10" style={{ minHeight: 520 }}>
          {/* Logo + Welcome */}
          {step === 0 && (
            <div className="flex flex-col items-center mb-8">
              <div className="mb-4">
                <WakaLabLogo className="w-12 h-12" />
              </div>
              <h1 className="text-xl font-bold text-gray-900 mb-1">
                {displayName ? `반갑습니다, ${displayName}님!` : '반갑습니다!'}
              </h1>
              <p className="text-sm text-gray-500">{current.subtitle}</p>
            </div>
          )}

          {/* Step title (2~4단계) */}
          {step > 0 && (
            <div className="mb-6">
              <p className="text-[10px] font-bold text-gray-400 tracking-wider mb-2">STEP {step + 1} / {STEPS.length}</p>
              <h2 className="text-lg font-bold text-gray-900 mb-1">{current.title}</h2>
              {current.subtitle && <p className="text-sm text-gray-500">{current.subtitle}</p>}
            </div>
          )}

          {/* Step 1: 직업 */}
          {step === 0 && (
            <fieldset>
              <div className="space-y-2">
                {JOB_ROLES.map((role) => (
                  <label
                    key={role.value}
                    className={`flex items-center gap-3 px-4 py-3 rounded-xl border cursor-pointer transition-all ${
                      jobRole === role.value
                        ? 'border-gray-900 bg-gray-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      jobRole === role.value ? 'border-gray-900' : 'border-gray-300'
                    }`}>
                      {jobRole === role.value && <div className="w-2 h-2 rounded-full bg-gray-900" />}
                    </div>
                    <span className="text-sm text-gray-700">{role.label}</span>
                    <input type="radio" name="job_role" value={role.value} checked={jobRole === role.value} onChange={() => setJobRole(role.value)} className="sr-only" />
                  </label>
                ))}
              </div>
            </fieldset>
          )}

          {/* Step 2: 회사 유형 */}
          {step === 1 && (
            <div className="space-y-2">
              {COMPANY_TYPES.map((type) => (
                <label
                  key={type.value}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl border cursor-pointer transition-all ${
                    companyType === type.value
                      ? 'border-gray-900 bg-gray-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                    companyType === type.value ? 'border-gray-900' : 'border-gray-300'
                  }`}>
                    {companyType === type.value && <div className="w-2 h-2 rounded-full bg-gray-900" />}
                  </div>
                  <span className="text-sm text-gray-700">{type.label}</span>
                  <input type="radio" name="company_type" value={type.value} checked={companyType === type.value} onChange={() => setCompanyType(type.value)} className="sr-only" />
                </label>
              ))}
            </div>
          )}

          {/* Step 3: 카테고리 (다중선택) */}
          {step === 2 && (
            <div className="grid grid-cols-2 gap-2">
              {CATEGORIES.map((cat) => (
                <label
                  key={cat.value}
                  className={`flex items-center gap-2.5 px-3 py-3 rounded-xl border cursor-pointer transition-all ${
                    categories.includes(cat.value)
                      ? 'border-gray-900 bg-gray-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                    categories.includes(cat.value) ? 'bg-gray-900 border-gray-900' : 'border-gray-300'
                  }`}>
                    {categories.includes(cat.value) && <Check className="w-3 h-3 text-white" />}
                  </div>
                  <span className="text-sm text-gray-700">{cat.label}</span>
                  <input type="checkbox" checked={categories.includes(cat.value)} onChange={() => toggleCategory(cat.value)} className="sr-only" />
                </label>
              ))}
            </div>
          )}

          {/* Step 4: 유입 경로 */}
          {step === 3 && (
            <div className="space-y-2">
              {CHANNELS.map((ch) => (
                <label
                  key={ch.value}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl border cursor-pointer transition-all ${
                    channel === ch.value
                      ? 'border-gray-900 bg-gray-50'
                      : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                    channel === ch.value ? 'border-gray-900' : 'border-gray-300'
                  }`}>
                    {channel === ch.value && <div className="w-2 h-2 rounded-full bg-gray-900" />}
                  </div>
                  <span className="text-sm text-gray-700">{ch.label}</span>
                  <input type="radio" name="channel" value={ch.value} checked={channel === ch.value} onChange={() => setChannel(ch.value)} className="sr-only" />
                </label>
              ))}
            </div>
          )}

          {/* Navigation */}
          <div className="flex items-center gap-3 mt-8">
            {step > 0 && (
              <button
                onClick={() => setStep(step - 1)}
                className="px-4 py-2.5 text-sm font-medium text-gray-500 hover:text-gray-900 transition-colors"
              >
                이전
              </button>
            )}
            <button
              onClick={handleNext}
              disabled={!current.canNext || submitting}
              className="flex-1 flex items-center justify-center gap-1.5 py-3 bg-gray-900 text-white text-sm font-medium rounded-full hover:bg-gray-800 transition-colors disabled:opacity-40"
            >
              {submitting ? '저장 중...' : isLast ? '시작하기' : '다음'}
              {!isLast && !submitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </div>

          {/* Step dots */}
          <div className="flex justify-center gap-1.5 mt-5">
            {STEPS.map((_, i) => (
              <div
                key={i}
                className={`h-2 rounded-full transition-all duration-300 ${
                  i === step ? 'bg-gray-900 w-5' : i < step ? 'bg-gray-400 w-2' : 'bg-gray-200 w-2'
                }`}
              />
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
