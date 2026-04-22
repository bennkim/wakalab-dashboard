import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { trigger } from '../../lib/tracker/trigger';
import { useScrollReveal } from '../../hooks/useScrollReveal';
import { AnalysisReportMockup, TimelineMockup, CompareMockup } from './mockups/HeroMockups';

const ease = [0.16, 1, 0.3, 1] as [number, number, number, number];

export default function HeroSection() {
  const [current, setCurrent] = useState(0);
  const { ref: heroRef, visible: heroVisible } = useScrollReveal();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const headlines = [
    {
      lines: [t('hero.headline1_line1'), t('hero.headline1_line2')],
      badge1: { label: t('hero.badge_hook_label'), value: t('hero.badge_hook_value'), color: 'text-green-600' },
      badge2: { label: t('hero.badge_dynamics'), value: '51', color: 'text-blue-600' },
    },
    {
      lines: [t('hero.headline2_line1'), t('hero.headline2_line2')],
      badge1: { label: t('hero.badge_dynamics'), value: '51', color: 'text-blue-600' },
      badge2: { label: t('hero.badge_structure'), value: '87', color: 'text-purple-600' },
    },
    {
      lines: [t('hero.headline3_line1'), t('hero.headline3_line2')],
      badge1: { label: t('hero.badge_compare_label'), value: t('hero.badge_compare_value'), color: 'text-orange-600' },
      badge2: { label: t('hero.badge_improve'), value: '5', color: 'text-red-600' },
    },
  ];

  const goTo = useCallback((idx: number) => setCurrent(idx), []);

  useEffect(() => {
    if (!heroVisible) return;
    const timer = setInterval(() => {
      setCurrent((prev) => (prev + 1) % headlines.length);
    }, 3500);
    return () => clearInterval(timer);
  }, [heroVisible, headlines.length]);

  function handleCTA() {
    trigger('Landing_Hero_CTA_Btn_Click');
    navigate('/app/analyze');
  }

  const slide = headlines[current];

  return (
    <section ref={heroRef} className="relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute top-[-20%] left-1/2 -translate-x-1/2 w-[800px] h-[600px] rounded-full bg-gradient-to-b from-gray-200/40 to-transparent blur-3xl" />
      </div>

      <div className="relative max-w-6xl mx-auto px-6 pt-20 pb-16 sm:pt-28 sm:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          {/* Left: Text + CTA */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease }}
          >
            <span className="inline-block px-3 py-1 text-[11px] font-medium tracking-widest uppercase text-gray-400 border border-gray-200 rounded-full mb-6">
              Commerce Video Intelligence · <span className="text-blue-500">BETA</span>
            </span>

            {/* Rotating headline */}
            <div className="h-[5.5rem] sm:h-[7rem] lg:h-[8rem] relative overflow-hidden">
              <AnimatePresence mode="wait">
                <motion.h1
                  key={current}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  transition={{ duration: 0.5, ease }}
                  className="text-[2.25rem] sm:text-5xl lg:text-[3.5rem] font-bold tracking-tight text-gray-900 leading-[1.1] absolute inset-0"
                >
                  {slide.lines[0]}
                  <br />
                  <span className="text-gray-900">{slide.lines[1]}</span>
                </motion.h1>
              </AnimatePresence>
            </div>

            {/* Indicators */}
            <div className="flex gap-2 mt-4 mb-5">
              {headlines.map((_, i) => (
                <button
                  key={i}
                  onClick={() => goTo(i)}
                  className={`w-2 h-2 rounded-full transition-all duration-300 ${
                    i === current ? 'bg-gray-900 w-6' : 'bg-gray-300 hover:bg-gray-400'
                  }`}
                  aria-label={t('hero.headline_aria', { num: i + 1 })}
                />
              ))}
            </div>

            <p className="text-base sm:text-lg text-gray-500 leading-relaxed max-w-md">
              {t('hero.description_main')}
              <br className="hidden sm:block" />
              {t('hero.description_sub')}
            </p>

            <div className="mt-8">
              <button
                onClick={handleCTA}
                className="px-8 py-3.5 bg-gray-900 hover:bg-gray-800 text-white text-base font-medium rounded-full transition-colors"
              >
                {t('hero.cta_beta')}
              </button>
            </div>
          </motion.div>

          {/* Right: Screenshot placeholder — synced with headline */}
          <motion.div
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.9, delay: 0.2, ease }}
            className="hidden lg:block"
          >
            <div className="relative" style={{ perspective: '1200px' }}>
              <div
                className="rounded-xl border border-gray-200 bg-gray-100 shadow-2xl shadow-gray-200/50 overflow-hidden"
                style={{ transform: 'rotateY(-6deg) rotateX(2deg)' }}
              >
                {/* Browser frame mockup */}
                <div className="flex items-center gap-1.5 px-4 py-2.5 bg-gray-50 border-b border-gray-200">
                  <div className="w-2.5 h-2.5 rounded-full bg-gray-300" />
                  <div className="w-2.5 h-2.5 rounded-full bg-gray-300" />
                  <div className="w-2.5 h-2.5 rounded-full bg-gray-300" />
                  <div className="ml-3 flex-1 h-5 bg-gray-200 rounded-md" />
                </div>
                {/* Placeholder content — transitions with headline */}
                <AnimatePresence mode="wait">
                  <motion.div
                    key={current}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.5, ease }}
                    className="aspect-[4/3] bg-white overflow-y-auto"
                  >
                    {current === 0 && <AnalysisReportMockup />}
                    {current === 1 && <TimelineMockup />}
                    {current === 2 && <CompareMockup />}
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Floating badges — synced */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={`b1-${current}`}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.3 }}
                  className="absolute -top-3 -right-3 px-3 py-1.5 bg-white border border-gray-200 rounded-lg shadow-lg text-xs font-medium text-gray-700"
                >
                  {slide.badge1.label} <span className={slide.badge1.color}>{slide.badge1.value}</span>
                </motion.div>
              </AnimatePresence>
              <AnimatePresence mode="wait">
                <motion.div
                  key={`b2-${current}`}
                  initial={{ opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.3 }}
                  className="absolute -bottom-3 -left-3 px-3 py-1.5 bg-white border border-gray-200 rounded-lg shadow-lg text-xs font-medium text-gray-700"
                >
                  {slide.badge2.label} <span className={slide.badge2.color}>{slide.badge2.value}</span>
                </motion.div>
              </AnimatePresence>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
