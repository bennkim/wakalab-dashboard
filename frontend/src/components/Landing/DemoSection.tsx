import { useState, useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useScrollReveal } from '../../hooks/useScrollReveal';
import { logActivity } from './landingEvents';
import { DemoTimelineMockup, DemoFormulaMockup, DemoReportMockup } from './mockups/DemoMockups';

export default function DemoSection() {
  const [current, setCurrent] = useState(0);
  const { ref, visible } = useScrollReveal();
  const { t } = useTranslation();

  const slides = [
    { label: '타임라인 분석', component: <DemoTimelineMockup /> },
    { label: '광고 분석', component: <DemoFormulaMockup /> },
    { label: '종합 리포트', component: <DemoReportMockup /> },
  ];

  function go(dir: -1 | 1) {
    const next = (current + dir + slides.length) % slides.length;
    setCurrent(next);
    logActivity('landing_demo_view', { slide_index: next });
  }

  // 스와이프
  const touchStartX = useRef(0);
  const handleTouchStart = (e: React.TouchEvent) => { touchStartX.current = e.touches[0].clientX; };
  const handleTouchEnd = (e: React.TouchEvent) => {
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
  };

  return (
    <section className="py-20 sm:py-28 bg-gray-50">
      <div className="max-w-5xl mx-auto px-6" ref={ref}>
        <div
          className={`text-center mb-12 transition-all duration-700 ${
            visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
          }`}
        >
          <span className="text-xs font-medium tracking-widest uppercase text-gray-400">
            Live Demo
          </span>
          <h2 className="mt-3 text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight">
            {t('landingDemo.title')}
          </h2>
          <p className="mt-3 text-sm text-gray-500">
            {t('landingDemo.description')}
          </p>
        </div>

        {/* Carousel */}
        <div
          className={`relative transition-all duration-700 delay-200 ${
            visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
          }`}
        >
          <div className="rounded-2xl border border-gray-200/60 bg-white/70 backdrop-blur-sm shadow-sm overflow-hidden">
            {/* Tab pills */}
            <div className="flex gap-1.5 px-4 py-3 bg-gray-50/80 border-b border-gray-100/60 overflow-x-auto">
              {slides.map((s, i) => (
                <button
                  key={i}
                  onClick={() => {
                    setCurrent(i);
                    logActivity('landing_demo_view', { slide_index: i });
                  }}
                  className={`flex-shrink-0 px-3.5 py-1.5 text-xs font-medium rounded-lg transition-colors ${
                    i === current
                      ? 'bg-gray-900 text-white'
                      : 'text-gray-500 hover:text-gray-900 hover:bg-gray-100 border border-gray-100'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {/* Slide content */}
            <div
              className="h-[420px] sm:h-[560px] overflow-y-auto"
              onTouchStart={handleTouchStart}
              onTouchEnd={handleTouchEnd}
            >
              {slides[current]?.component}
            </div>
          </div>

          {/* Nav arrows */}
          <button
            onClick={() => go(-1)}
            className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 border border-gray-200/60 shadow-sm hidden sm:flex items-center justify-center hover:bg-white transition-colors"
          >
            <ChevronLeft className="w-4 h-4 text-gray-600" />
          </button>
          <button
            onClick={() => go(1)}
            className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 border border-gray-200/60 shadow-sm hidden sm:flex items-center justify-center hover:bg-white transition-colors"
          >
            <ChevronRight className="w-4 h-4 text-gray-600" />
          </button>

          {/* Dots */}
          <div className="flex justify-center gap-1.5 mt-4">
            {slides.map((_, i) => (
              <button
                key={i}
                onClick={() => setCurrent(i)}
                className={`w-1.5 h-1.5 rounded-full transition-all ${
                  i === current ? 'bg-gray-900 w-4' : 'bg-gray-300'
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
