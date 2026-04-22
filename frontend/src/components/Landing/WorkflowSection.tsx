import { Link2, Cpu, FileText } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useScrollReveal } from '../../hooks/useScrollReveal';
import { WorkflowAnalysisMini, WorkflowCoachingMini, WorkflowScriptMini } from './mockups/WorkflowMockups';

export default function WorkflowSection() {
  const { ref, visible } = useScrollReveal();
  const { t } = useTranslation();

  const steps = [
    {
      num: '01',
      icon: Link2,
      title: t('landingWorkflow.step1_title', 'URL 입력'),
      desc: t('landingWorkflow.step1_desc_v2', '분석할 영상의 URL을 붙여넣기만 하면 됩니다. TikTok, YouTube, Instagram 모두 지원합니다.'),
      mini: <WorkflowAnalysisMini />,
    },
    {
      num: '02',
      icon: Cpu,
      title: t('landingWorkflow.step2_title_v2', 'AI 분석'),
      desc: t('landingWorkflow.step2_desc_v2', 'AI가 영상을 13단계로 분석합니다. 훅, 소구, 구조, 몰입도까지 약 2분이면 완료됩니다.'),
      mini: <WorkflowCoachingMini />,
    },
    {
      num: '03',
      icon: FileText,
      title: t('landingWorkflow.step3_title_v2', '리포트 확인'),
      desc: t('landingWorkflow.step3_desc_v2', '타임라인 분석, 광고 분석, 종합 리포트를 확인하고 다음 액션을 잡으세요.'),
      mini: <WorkflowScriptMini />,
    },
  ];

  return (
    <section className="py-20 sm:py-28">
      <div className="max-w-4xl mx-auto px-6" ref={ref}>
        <div
          className={`text-center mb-16 transition-all duration-700 ${
            visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
          }`}
        >
          <span className="text-xs font-medium tracking-widest uppercase text-gray-400">
            Workflow
          </span>
          <h2 className="mt-3 text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight">
            {t('landingWorkflow.title')}
          </h2>
        </div>

        <div className="relative grid grid-cols-1 lg:grid-cols-3 gap-8 lg:gap-6">
          {/* 연결선 (데스크톱) */}
          <div className="hidden lg:block absolute top-14 left-[16%] right-[16%] h-px bg-gray-200/60" />

          {steps.map((step, i) => {
            const Icon = step.icon;
            return (
              <div
                key={step.num}
                className={`relative text-center flex flex-col h-full transition-all duration-600 ${
                  visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
                }`}
                style={{ transitionDelay: visible ? `${i * 120}ms` : '0ms' }}
              >
                {/* 아이콘 박스 */}
                <div className="relative z-10 mx-auto w-28 h-28 rounded-2xl bg-white/70 backdrop-blur-sm border border-gray-200/60 shadow-sm flex flex-col items-center justify-center mb-5 transition-shadow duration-300 hover:shadow-md">
                  <Icon className="w-7 h-7 text-gray-900 mb-1.5" strokeWidth={1.5} />
                  <span className="text-[10px] font-mono text-gray-300">{step.num}</span>
                </div>

                <h3 className="text-lg font-bold text-gray-900 tracking-tight">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm text-gray-500 leading-relaxed max-w-[260px] mx-auto">
                  {step.desc}
                </p>

                {/* 미니 목업 */}
                <div className="mt-auto">
                  {step.mini}
                </div>

                {/* 화살표 (데스크톱) */}
                {i < steps.length - 1 && (
                  <div className="hidden lg:block absolute top-14 -right-3 translate-x-1/2 z-20">
                    <svg width="8" height="12" viewBox="0 0 8 12" fill="none" className="text-gray-300">
                      <path d="M1.5 1L6.5 6L1.5 11" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
