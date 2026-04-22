import { useState } from 'react';
import {
  ArrowRight, Check, Crown, Sparkles,
  Microscope, ArrowLeftRight, Radar, BookOpen, Pencil,
} from 'lucide-react';
import { WakaLabLogo } from '../ui/WakaLabLogo';
import { requestProTrial } from '../../lib/api';
import { Dialog, DialogContent } from '../ui/dialog';

interface ProTrialModalProps {
  onClose: () => void;
  onActivated?: () => void;
}

const SATISFACTION_OPTIONS = [
  { value: 'very_satisfied', label: '매우 만족', emoji: '😍' },
  { value: 'satisfied', label: '만족', emoji: '😊' },
  { value: 'neutral', label: '보통', emoji: '😐' },
  { value: 'unsatisfied', label: '아쉬움', emoji: '😕' },
];

const FEATURE_OPTIONS = [
  { value: 'analyze', label: '영상 분석', icon: Microscope },
  { value: 'compare', label: '비교 분석', icon: ArrowLeftRight },
  { value: 'radar', label: '레이더', icon: Radar },
  { value: 'library', label: '라이브러리', icon: BookOpen },
  { value: 'guide', label: '제작 가이드', icon: Pencil },
];

const PRICE_OPTIONS = [
  { value: 'free', label: '무료만 사용할 것 같아요' },
  { value: 'under_10k', label: '월 1만원 이하' },
  { value: 'under_30k', label: '월 1~3만원' },
  { value: 'under_50k', label: '월 3~5만원' },
  { value: 'over_50k', label: '월 5만원 이상' },
];

const RECOMMEND_OPTIONS = [
  { value: 'definitely', label: '꼭 추천할게요', emoji: '🤩' },
  { value: 'probably', label: '아마 추천할 것 같아요', emoji: '👍' },
  { value: 'not_sure', label: '잘 모르겠어요', emoji: '🤔' },
  { value: 'no', label: '아직은 아니에요', emoji: '😅' },
];

const STEPS = [
  { key: 'intro', title: '' },
  { key: 'satisfaction', title: '분석 결과는 만족스러우셨나요?' },
  { key: 'features', title: '어떤 기능이 가장 유용하셨나요?' },
  { key: 'desired', title: '추가로 있었으면 하는 기능이 있나요?' },
  { key: 'price', title: '이 서비스에 적정한 가격은 얼마일까요?' },
  { key: 'recommend', title: '주변에 추천하실 의향이 있으신가요?' },
];

export default function ProTrialModal({ onClose, onActivated }: ProTrialModalProps) {
  const [step, setStep] = useState(0);
  const [satisfaction, setSatisfaction] = useState('');
  const [usefulFeatures, setUsefulFeatures] = useState<string[]>([]);
  const [desiredFeatures, setDesiredFeatures] = useState('');
  const [priceRange, setPriceRange] = useState('');
  const [recommendation, setRecommendation] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  function toggleFeature(f: string) {
    setUsefulFeatures((prev) => prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]);
  }

  const canNext = [
    true, // intro
    !!satisfaction,
    usefulFeatures.length > 0,
    true, // desired (optional)
    !!priceRange,
    !!recommendation,
  ][step] ?? true;

  const isLast = step === STEPS.length - 1;

  async function handleNext() {
    if (!isLast) {
      setStep(step + 1);
      return;
    }
    setSubmitting(true);
    try {
      await requestProTrial({
        satisfaction,
        useful_features: usefulFeatures,
        desired_features: desiredFeatures,
        price_range: priceRange,
        recommendation,
      });
      setDone(true);
      onActivated?.();
    } catch {
      // ignore
    } finally {
      setSubmitting(false);
    }
  }

  if (done) {
    return (
      <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
        <DialogContent className="max-w-md p-0 overflow-hidden">
          <div className="p-8 sm:p-10 text-center">
            <div className="w-16 h-16 bg-amber-50 rounded-full flex items-center justify-center mx-auto mb-5">
              <Crown className="w-8 h-8 text-amber-500" />
            </div>
            <h2 className="text-xl font-bold text-gray-900 mb-2">Pro 플랜이 활성화되었습니다!</h2>
            <p className="text-sm text-gray-500 mb-2">Pro 플랜의 모든 기능을 이용하실 수 있습니다.</p>
            <div className="bg-gray-50 rounded-xl p-4 mb-6">
              <div className="grid grid-cols-2 gap-2 text-xs text-gray-600">
                <div className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-500" />분석 50회</div>
                <div className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-500" />비교 20회</div>
                <div className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-500" />라이브러리 200개</div>
                <div className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-500" />레이더 5채널</div>
              </div>
            </div>
            <button
              onClick={() => {
                if (typeof window !== 'undefined' && (window as any).fbq) {
                  (window as any).fbq('track', 'Purchase', {
                    value: 0,
                    currency: 'KRW',
                    content_name: 'Pro Plan',
                    content_category: 'subscription',
                  });
                }
                onClose();
              }}
              className="w-full py-3 bg-gray-900 text-white text-sm font-medium rounded-full hover:bg-gray-800 transition-colors"
            >
              시작하기
            </button>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-md p-0 overflow-hidden">
        {/* Progress */}
        <div className="h-1 bg-gray-100">
          <div className="h-full bg-gray-900 transition-all duration-500" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
        </div>

        <div className="p-8 sm:p-10" style={{ minHeight: 480 }}>
          {/* Step 0: Intro — 결제처럼 보이는 Pro 소개 */}
          {step === 0 && (
            <div className="flex flex-col items-center text-center">
              <div className="mb-5">
                <WakaLabLogo className="w-14 h-14" />
              </div>
              <h2 className="text-xl font-bold text-gray-900 mb-2">Pro 플랜으로 업그레이드</h2>
              <p className="text-sm text-gray-500 mb-6">간단한 피드백을 남겨주시면<br/><span className="font-semibold text-gray-900">Pro 플랜</span>을 바로 시작해드립니다.</p>

              <div className="w-full bg-gray-50 rounded-xl p-5 mb-6 text-left">
                <div className="flex items-center gap-2 mb-3">
                  <Crown className="w-4 h-4 text-amber-500" />
                  <span className="text-sm font-semibold text-gray-900">Pro 플랜 혜택</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs text-gray-600">
                  <div className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />영상 분석 50회</div>
                  <div className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />비교 분석 20회</div>
                  <div className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />라이브러리 200개</div>
                  <div className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />레이더 5채널</div>
                  <div className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />제작가이드 30회</div>
                  <div className="flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />대본 생성 10회</div>
                </div>
              </div>

              <p className="text-[11px] text-gray-400">피드백 제출 후 바로 시작됩니다</p>
            </div>
          )}

          {/* Step 1: 만족도 */}
          {step === 1 && (
            <div>
              <p className="text-[10px] font-bold text-gray-400 tracking-wider mb-2">STEP 1 / 5</p>
              <h2 className="text-lg font-bold text-gray-900 mb-1">{STEPS[1]!.title}</h2>
              <p className="text-sm text-gray-500 mb-6">솔직한 의견이 서비스 개선에 큰 도움이 됩니다</p>
              <div className="grid grid-cols-2 gap-3">
                {SATISFACTION_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setSatisfaction(opt.value)}
                    className={`flex flex-col items-center gap-2 p-4 rounded-xl border transition-all ${
                      satisfaction === opt.value ? 'border-gray-900 bg-gray-50' : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <span className="text-2xl">{opt.emoji}</span>
                    <span className="text-sm text-gray-700">{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 2: 유용했던 기능 */}
          {step === 2 && (
            <div>
              <p className="text-[10px] font-bold text-gray-400 tracking-wider mb-2">STEP 2 / 5</p>
              <h2 className="text-lg font-bold text-gray-900 mb-1">{STEPS[2]!.title}</h2>
              <p className="text-sm text-gray-500 mb-6">여러 개 선택할 수 있어요</p>
              <div className="space-y-2">
                {FEATURE_OPTIONS.map((feat) => {
                  const FIcon = feat.icon;
                  const selected = usefulFeatures.includes(feat.value);
                  return (
                    <button
                      key={feat.value}
                      onClick={() => toggleFeature(feat.value)}
                      className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border transition-all text-left ${
                        selected ? 'border-gray-900 bg-gray-50' : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                        selected ? 'bg-gray-900 border-gray-900' : 'border-gray-300'
                      }`}>
                        {selected && <Check className="w-3 h-3 text-white" />}
                      </div>
                      <FIcon className="w-4 h-4 text-gray-500 shrink-0" />
                      <span className="text-sm text-gray-700">{feat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Step 3: 추가 기능 요청 */}
          {step === 3 && (
            <div>
              <p className="text-[10px] font-bold text-gray-400 tracking-wider mb-2">STEP 3 / 5</p>
              <h2 className="text-lg font-bold text-gray-900 mb-1">{STEPS[3]!.title}</h2>
              <p className="text-sm text-gray-500 mb-6">자유롭게 적어주세요 (선택 사항)</p>
              <textarea
                value={desiredFeatures}
                onChange={(e) => setDesiredFeatures(e.target.value)}
                placeholder="예: 경쟁사 자동 비교, 트렌드 리포트, 팀 공유 기능 등"
                rows={5}
                className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10 focus:border-gray-300 resize-none"
              />
            </div>
          )}

          {/* Step 4: 가격 */}
          {step === 4 && (
            <div>
              <p className="text-[10px] font-bold text-gray-400 tracking-wider mb-2">STEP 4 / 5</p>
              <h2 className="text-lg font-bold text-gray-900 mb-1">{STEPS[4]!.title}</h2>
              <p className="text-sm text-gray-500 mb-6">요금제 설계에 참고하겠습니다</p>
              <div className="space-y-2">
                {PRICE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setPriceRange(opt.value)}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border transition-all text-left ${
                      priceRange === opt.value ? 'border-gray-900 bg-gray-50' : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                      priceRange === opt.value ? 'border-gray-900' : 'border-gray-300'
                    }`}>
                      {priceRange === opt.value && <div className="w-2 h-2 rounded-full bg-gray-900" />}
                    </div>
                    <span className="text-sm text-gray-700">{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Step 5: 추천 */}
          {step === 5 && (
            <div>
              <p className="text-[10px] font-bold text-gray-400 tracking-wider mb-2">STEP 5 / 5</p>
              <h2 className="text-lg font-bold text-gray-900 mb-1">{STEPS[5]!.title}</h2>
              <p className="text-sm text-gray-500 mb-6">마지막 질문이에요!</p>
              <div className="grid grid-cols-2 gap-3">
                {RECOMMEND_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setRecommendation(opt.value)}
                    className={`flex flex-col items-center gap-2 p-4 rounded-xl border transition-all ${
                      recommendation === opt.value ? 'border-gray-900 bg-gray-50' : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <span className="text-2xl">{opt.emoji}</span>
                    <span className="text-xs text-gray-700 text-center">{opt.label}</span>
                  </button>
                ))}
              </div>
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
              disabled={!canNext || submitting}
              className="flex-1 flex items-center justify-center gap-1.5 py-3 bg-gray-900 text-white text-sm font-medium rounded-full hover:bg-gray-800 transition-colors disabled:opacity-40"
            >
              {submitting ? '처리 중...' : step === 0 ? '피드백 남기고 Pro 시작하기' : isLast ? 'Pro 시작하기' : '다음'}
              {!submitting && step > 0 && !isLast && <ArrowRight className="w-4 h-4" />}
              {!submitting && (step === 0 || isLast) && <Sparkles className="w-4 h-4" />}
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
