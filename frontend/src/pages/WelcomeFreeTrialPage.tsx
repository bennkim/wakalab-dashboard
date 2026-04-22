import { Link } from 'react-router-dom';
import { CheckCircle, ArrowRight } from 'lucide-react';
import SEOHead from '../components/SEOHead';

export default function WelcomeFreeTrialPage() {
  return (
    <>
      <SEOHead page="welcome" />
      <div className="min-h-screen bg-gradient-to-br from-green-50 via-white to-blue-50 flex items-center justify-center px-4">
        <div className="max-w-2xl w-full text-center">
          {/* 성공 아이콘 */}
          <div className="mb-8">
            <div className="inline-flex items-center justify-center w-24 h-24 bg-green-100 rounded-full mb-6">
              <CheckCircle className="w-16 h-16 text-green-600" />
            </div>
            <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-4">
              🎉 축하합니다!
            </h1>
            <p className="text-xl text-gray-600">
              1개월 무제한 이용권이 발급되었습니다
            </p>
          </div>

          {/* 혜택 안내 */}
          <div className="bg-white rounded-2xl shadow-xl p-8 mb-8 text-left">
            <h2 className="text-2xl font-bold text-gray-900 mb-6 text-center">
              지금 바로 사용 가능합니다
            </h2>
            
            <div className="space-y-4">
              <div className="flex items-start gap-4 p-4 bg-blue-50 rounded-lg">
                <CheckCircle className="w-6 h-6 text-blue-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-gray-900">무제한 영상 분석</p>
                  <p className="text-sm text-gray-600">커머스 숏폼 영상을 컷 단위로 분석하세요</p>
                </div>
              </div>
              
              <div className="flex items-start gap-4 p-4 bg-purple-50 rounded-lg">
                <CheckCircle className="w-6 h-6 text-purple-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-gray-900">AI 레시피 생성</p>
                  <p className="text-sm text-gray-600">분석 결과를 재현 가능한 패턴으로 변환</p>
                </div>
              </div>
              
              <div className="flex items-start gap-4 p-4 bg-green-50 rounded-lg">
                <CheckCircle className="w-6 h-6 text-green-600 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-gray-900">경쟁사 비교 분석</p>
                  <p className="text-sm text-gray-600">우리 영상 vs 경쟁사 영상 심층 비교</p>
                </div>
              </div>
            </div>
          </div>

          {/* CTA */}
          <Link
            to="/app/analyze"
            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold px-8 py-4 rounded-lg transition-colors text-lg"
          >
            첫 영상 분석 시작하기
            <ArrowRight className="w-5 h-5" />
          </Link>

          <p className="mt-6 text-sm text-gray-500">
            30일 후 자동으로 유료 플랜으로 전환됩니다<br />
            언제든지 설정에서 취소 가능합니다
          </p>
        </div>
      </div>
    </>
  );
}
