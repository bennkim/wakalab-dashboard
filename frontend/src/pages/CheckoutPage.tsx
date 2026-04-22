import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CreditCard, Lock } from 'lucide-react';
import SEOHead from '../components/SEOHead';

export default function CheckoutPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const plan = searchParams.get('plan') || 'monthly';
  const [isProcessing, setIsProcessing] = useState(false);

  const planDetails = {
    monthly: { price: 49000, name: '월간 플랜', period: '/월' },
    yearly: { price: 390000, name: '연간 플랜', period: '/년' }
  };

  const selectedPlan = planDetails[plan as keyof typeof planDetails] || planDetails.monthly;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsProcessing(true);

    // Meta Pixel InitiateCheckout 이벤트는 이미 페이지 로드 시 발화됨
    // 여기서는 Purchase 이벤트만 쏜다
    if (typeof window !== 'undefined' && (window as any).fbq) {
      (window as any).fbq('track', 'Purchase', {
        value: selectedPlan.price,
        currency: 'KRW',
        content_name: selectedPlan.name
      });
    }

    // GA4 이벤트도 추가
    if (typeof window !== 'undefined' && (window as any).gtag) {
      (window as any).gtag('event', 'purchase', {
        value: selectedPlan.price,
        currency: 'KRW',
        items: [{
          item_name: selectedPlan.name,
          price: selectedPlan.price
        }]
      });
    }

    // 무료 전환 페이지로 이동
    setTimeout(() => {
      navigate('/welcome-free-trial');
    }, 500);
  };

  // 페이지 로드 시 InitiateCheckout 이벤트 발화
  useState(() => {
    if (typeof window !== 'undefined' && (window as any).fbq) {
      (window as any).fbq('track', 'InitiateCheckout', {
        value: selectedPlan.price,
        currency: 'KRW',
        content_name: selectedPlan.name
      });
    }
    if (typeof window !== 'undefined' && (window as any).gtag) {
      (window as any).gtag('event', 'begin_checkout', {
        value: selectedPlan.price,
        currency: 'KRW',
        items: [{
          item_name: selectedPlan.name,
          price: selectedPlan.price
        }]
      });
    }
  });

  return (
    <>
      <SEOHead page="checkout" />
      <div className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6">
        <div className="max-w-2xl mx-auto">
          {/* 헤더 */}
          <div className="text-center mb-8">
            <div className="inline-flex items-center gap-2 bg-green-50 text-green-700 px-4 py-2 rounded-full mb-4">
              <span className="font-semibold">🎉 첫 달 무료 체험</span>
            </div>
            <h1 className="text-3xl font-bold text-gray-900">결제 정보 입력</h1>
            <p className="text-gray-600 mt-2">오늘 결제되지 않습니다 · 30일 후 자동 시작</p>
          </div>

          {/* 플랜 정보 */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
            <div className="flex justify-between items-center">
              <div>
                <p className="text-sm text-gray-600">선택한 플랜</p>
                <p className="text-lg font-semibold text-gray-900">{selectedPlan.name}</p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-bold text-gray-900">₩{selectedPlan.price.toLocaleString()}</p>
                <p className="text-sm text-gray-600">{selectedPlan.period}</p>
              </div>
            </div>
          </div>

          {/* 결제 폼 */}
          <form onSubmit={handleSubmit} className="bg-white rounded-xl shadow-sm border border-gray-200 p-6 space-y-6">
            {/* 카드 정보 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                카드 번호
              </label>
              <div className="relative">
                <input
                  type="text"
                  placeholder="1234 5678 9012 3456"
                  disabled
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg pl-12 bg-gray-50 text-gray-500"
                />
                <CreditCard className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  유효기간
                </label>
                <input
                  type="text"
                  placeholder="MM / YY"
                  disabled
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-gray-50 text-gray-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  CVC
                </label>
                <input
                  type="text"
                  placeholder="123"
                  disabled
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-gray-50 text-gray-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                카드 소유자명
              </label>
              <input
                type="text"
                placeholder="홍길동"
                disabled
                className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-gray-50 text-gray-500"
              />
            </div>

            {/* 보안 안내 */}
            <div className="flex items-start gap-3 bg-gray-50 p-4 rounded-lg">
              <Lock className="w-5 h-5 text-gray-400 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-gray-600">
                <p className="font-medium text-gray-700 mb-1">안전한 결제</p>
                <p>모든 결제 정보는 256비트 SSL로 암호화되어 전송됩니다.</p>
              </div>
            </div>

            {/* 제출 버튼 */}
            <button
              type="submit"
              disabled={isProcessing}
              className="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold py-4 rounded-lg transition-colors"
            >
              {isProcessing ? '처리 중...' : '무료 체험 시작하기'}
            </button>

            <p className="text-xs text-gray-500 text-center">
              30일 무료 체험 후 자동으로 {selectedPlan.period} 요금이 청구됩니다.<br />
              언제든지 취소 가능합니다.
            </p>
          </form>
        </div>
      </div>
    </>
  );
}
