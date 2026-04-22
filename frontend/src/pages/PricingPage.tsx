import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import SEOHead from '../components/SEOHead';

export default function PricingPage() {
  return (
    <>
      <SEOHead page="pricing" />
      <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-24">
          <div className="text-center mb-16">
            <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-4">
              요금제
            </h1>
            <p className="text-xl text-gray-600">
              첫 달 무료로 시작하세요
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-8 max-w-4xl mx-auto">
            {/* 월간 플랜 */}
            <div className="bg-white rounded-2xl shadow-xl p-8 border-2 border-gray-200">
              <div className="mb-6">
                <h3 className="text-2xl font-bold text-gray-900 mb-2">월간 플랜</h3>
                <div className="flex items-baseline mb-4">
                  <span className="text-5xl font-bold text-gray-900">₩49,000</span>
                  <span className="text-gray-500 ml-2">/월</span>
                </div>
                <p className="text-gray-600">매월 자동 결제</p>
              </div>
              
              <ul className="space-y-4 mb-8">
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                  <span className="text-gray-700">무제한 영상 분석</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                  <span className="text-gray-700">AI 기반 레시피 생성</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                  <span className="text-gray-700">경쟁사 비교 분석</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                  <span className="text-gray-700">레이더 모니터링</span>
                </li>
              </ul>

              <Link
                to="/checkout?plan=monthly"
                className="block w-full py-3 px-6 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg text-center transition-colors"
              >
                무료로 시작하기
              </Link>
            </div>

            {/* 연간 플랜 */}
            <div className="bg-white rounded-2xl shadow-xl p-8 border-2 border-blue-600 relative">
              <div className="absolute -top-4 left-1/2 -translate-x-1/2">
                <span className="bg-blue-600 text-white px-4 py-1 rounded-full text-sm font-semibold">
                  20% 할인
                </span>
              </div>
              
              <div className="mb-6">
                <h3 className="text-2xl font-bold text-gray-900 mb-2">연간 플랜</h3>
                <div className="flex items-baseline mb-4">
                  <span className="text-5xl font-bold text-gray-900">₩390,000</span>
                  <span className="text-gray-500 ml-2">/년</span>
                </div>
                <p className="text-gray-600">연 588,000원 → <span className="font-semibold text-blue-600">198,000원 절약</span></p>
              </div>
              
              <ul className="space-y-4 mb-8">
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                  <span className="text-gray-700">무제한 영상 분석</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                  <span className="text-gray-700">AI 기반 레시피 생성</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                  <span className="text-gray-700">경쟁사 비교 분석</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-green-500 flex-shrink-0 mt-0.5" />
                  <span className="text-gray-700">레이더 모니터링</span>
                </li>
                <li className="flex items-start gap-3">
                  <Check className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
                  <span className="text-gray-700 font-semibold">우선 고객 지원</span>
                </li>
              </ul>

              <Link
                to="/checkout?plan=yearly"
                className="block w-full py-3 px-6 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-lg text-center transition-colors"
              >
                무료로 시작하기
              </Link>
            </div>
          </div>

          <div className="mt-12 text-center text-sm text-gray-500">
            <p>첫 30일 무료 체험 · 언제든지 취소 가능</p>
          </div>
        </div>
      </div>
    </>
  );
}
