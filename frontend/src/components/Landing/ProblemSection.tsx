import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useScrollReveal } from '../../hooks/useScrollReveal';

const STATS = [
  { value: '73%', desc: 'problem.stat1' },
  { value: '2.1x', desc: 'problem.stat2' },
  { value: '< 3s', desc: 'problem.stat3' },
];

export default function ProblemSection() {
  const { ref, visible } = useScrollReveal();
  const { t } = useTranslation();

  // 감정적 타이핑 효과 — 문제 상황 한줄씩
  const painLines = [
    t('problem.item1'),
    t('problem.item2'),
    t('problem.item3'),
  ];
  const [activeLine, setActiveLine] = useState(0);

  useEffect(() => {
    if (!visible) return;
    const timer = setInterval(() => {
      setActiveLine(prev => (prev + 1) % painLines.length);
    }, 3000);
    return () => clearInterval(timer);
  }, [visible, painLines.length]);

  return (
    <section className="py-24 sm:py-32 bg-white">
      <div className="max-w-5xl mx-auto px-6" ref={ref}>

        {/* 헤드라인 */}
        <div
          className={`text-center mb-16 transition-all duration-700 ${
            visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
          }`}
        >
          <h2 className="text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight">
            {t('problem.title')}
          </h2>
        </div>

        {/* 문제 상황 — 로테이팅 텍스트 */}
        <div
          className={`relative h-24 sm:h-20 mb-16 overflow-hidden transition-all duration-700 delay-200 ${
            visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
          }`}
        >
          {painLines.map((line, i) => (
            <p
              key={i}
              className={`absolute inset-0 flex items-center justify-center text-center text-lg sm:text-xl text-gray-500 leading-relaxed font-medium whitespace-pre-line transition-all duration-500 ${
                activeLine === i ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
              }`}
            >
              "{line}"
            </p>
          ))}
          {/* 인디케이터 */}
          <div className="absolute bottom-0 left-1/2 -translate-x-1/2 flex gap-1.5">
            {painLines.map((_, i) => (
              <button
                key={i}
                onClick={() => setActiveLine(i)}
                className={`w-1.5 h-1.5 rounded-full transition-all ${
                  activeLine === i ? 'bg-gray-900 w-4' : 'bg-gray-300'
                }`}
              />
            ))}
          </div>
        </div>

        {/* 팩트 수치 — 문제의 크기를 체감 */}
        <div className="grid grid-cols-3 gap-3 sm:gap-8">
          {STATS.map((stat, i) => (
            <div
              key={i}
              className={`text-center transition-all duration-700 ${
                visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
              }`}
              style={{ transitionDelay: visible ? `${400 + i * 120}ms` : '0ms' }}
            >
              <p className="text-2xl sm:text-4xl font-bold text-gray-900 tabular-nums tracking-tight">
                {stat.value}
              </p>
              <p className="mt-2 text-xs sm:text-sm text-gray-400 leading-relaxed">
                {t(stat.desc)}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
