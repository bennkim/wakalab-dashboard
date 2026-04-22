import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useScrollReveal } from '../../hooks/useScrollReveal';

// 기준일(2026-03-27) 1,420건 시작, 매일 1~10건 랜덤 증가 (날짜 기반 시드)
function getAnalyzedCount(): number {
  const BASE = 1420;
  const BASE_DATE = new Date('2026-03-27T00:00:00+09:00').getTime();
  const now = Date.now();
  const daysPassed = Math.floor((now - BASE_DATE) / (1000 * 60 * 60 * 24));
  if (daysPassed <= 0) return BASE;

  let total = BASE;
  for (let d = 1; d <= daysPassed; d++) {
    // 날짜 기반 결정론적 난수 (같은 날 = 같은 값)
    const seed = d * 2654435761; // Knuth multiplicative hash
    const rand = ((seed >>> 0) % 10) + 1; // 1~10
    total += rand;
  }
  return total;
}

const INITIAL_COUNT = getAnalyzedCount();

function AnimatedCounter({ target, visible }: { target: number; visible: boolean }) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!visible) return;
    let frame: number;
    const duration = 1500;
    const start = performance.now();

    function tick(now: number) {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      // ease-out
      const eased = 1 - Math.pow(1 - progress, 3);
      setCount(Math.round(eased * target));
      if (progress < 1) frame = requestAnimationFrame(tick);
    }

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, visible]);

  return <span>{count.toLocaleString()}</span>;
}

export default function SocialProofSection() {
  const { ref, visible } = useScrollReveal();
  const { t } = useTranslation();

  return (
    <section className="py-20 sm:py-28">
      <div className="max-w-3xl mx-auto px-6 text-center" ref={ref}>
        {/* Counter */}
        <div
          className={`mb-14 transition-all duration-700 ${
            visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
          }`}
        >
          <p className="text-sm text-gray-400 mb-2">{t('socialProof.counter_label')}</p>
          <p className="text-5xl sm:text-6xl font-bold text-gray-900 tracking-tight">
            <AnimatedCounter target={INITIAL_COUNT} visible={visible} />
            {t('socialProof.counter_unit') && (
              <span className="text-2xl sm:text-3xl text-gray-400 ml-1">{t('socialProof.counter_unit')}</span>
            )}
          </p>
        </div>

        {/* Quote */}
        <div
          className={`transition-all duration-700 delay-300 ${
            visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'
          }`}
        >
          <blockquote className="relative">
            <div className="text-4xl text-gray-200 absolute -top-4 -left-2 leading-none">&ldquo;</div>
            <p className="text-base sm:text-lg text-gray-700 leading-relaxed italic pl-6 whitespace-pre-line">
              {t('socialProof.quote')}
            </p>
            <footer className="mt-4 text-sm text-gray-400 pl-6">
              {t('socialProof.quote_author')}
            </footer>
          </blockquote>
        </div>
      </div>
    </section>
  );
}
