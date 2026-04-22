import { useState, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useScrollReveal } from '../../hooks/useScrollReveal';
import { motion, AnimatePresence } from 'framer-motion';

const MOCKUP_HEIGHT = 'h-[320px] sm:h-[360px]';

/* ── 1. 타임라인 분석 목업 ──────────────── */
function TimelineMockup() {
  const blocks = [
    { label: '훅', color: '#EF4444', w: 10, sec: '0–3s' },
    { label: '고민공감', color: '#F97316', w: 16, sec: '3–8s' },
    { label: '차별화', color: '#3B82F6', w: 22, sec: '8–15s' },
    { label: '시연', color: '#10B981', w: 32, sec: '15–25s' },
    { label: 'CTA', color: '#EC4899', w: 20, sec: '25–32s' },
  ];
  const curve = [
    { x: 0, y: 65 }, { x: 12, y: 72 }, { x: 25, y: 58 },
    { x: 38, y: 78 }, { x: 50, y: 65 }, { x: 62, y: 82 },
    { x: 75, y: 56 }, { x: 88, y: 42 }, { x: 100, y: 35 },
  ];
  const pathD = curve.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x * 2.4},${80 - p.y * 0.7}`).join(' ');
  const areaD = pathD + ` L240,80 L0,80 Z`;

  return (
    <div className="space-y-4 p-1">
      {/* 컬러바 */}
      <div>
        <p className="text-[10px] font-medium text-gray-400 mb-1.5">설득 흐름</p>
        <div className="flex h-7 rounded-lg overflow-hidden">
          {blocks.map((b, i) => (
            <motion.div
              key={i}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.5, delay: 0.2 + i * 0.08, ease: 'easeOut' }}
              className="origin-left flex items-center justify-center"
              style={{ width: `${b.w}%`, backgroundColor: b.color }}
            >
              <span className="text-[9px] text-white font-medium truncate px-1">{b.label}</span>
            </motion.div>
          ))}
        </div>
      </div>

      {/* 몰입도 곡선 */}
      <div>
        <p className="text-[10px] font-medium text-gray-400 mb-1.5">몰입도 곡선</p>
        <svg viewBox="0 0 240 85" className="w-full h-20">
          <defs>
            <linearGradient id="feat-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366f1" stopOpacity={0.15} />
              <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
            </linearGradient>
          </defs>
          {/* 50점 기준선 */}
          <line x1="0" y1={80 - 50 * 0.7} x2="240" y2={80 - 50 * 0.7} stroke="#ef4444" strokeWidth="0.5" strokeDasharray="3 3" opacity={0.4} />
          <motion.path
            d={areaD}
            fill="url(#feat-grad)"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.5 }}
          />
          <motion.path
            d={pathD}
            fill="none"
            stroke="#6366f1"
            strokeWidth="2"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.2, delay: 0.3, ease: 'easeOut' }}
          />
        </svg>
      </div>

      {/* 블록 라벨 */}
      <div className="flex flex-wrap items-center gap-1">
        {blocks.map((b, i) => (
          <motion.span
            key={i}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.8 + i * 0.06 }}
            className="flex items-center"
          >
            {i > 0 && <span className="mx-0.5 text-gray-300 text-[10px]">→</span>}
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md" style={{ backgroundColor: `${b.color}12`, color: b.color }}>
              {b.label}
            </span>
          </motion.span>
        ))}
      </div>

      {/* 메트릭 */}
      <div className="flex items-center justify-around py-2 rounded-lg bg-gray-50/80 border border-gray-100/60">
        {[
          { label: '길이', value: '32s' },
          { label: '블록', value: '5' },
          { label: '컷', value: '18' },
          { label: '평균 컷', value: '1.8s' },
        ].map((s, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 1.0 + i * 0.06 }}
            className="text-center"
          >
            <p className="text-sm font-bold text-gray-900 tabular-nums">{s.value}</p>
            <p className="text-[9px] text-gray-400">{s.label}</p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

/* ── 2. 블록별 진단 목업 ──────────────── */
function BlockDiagnosisMockup() {
  const items = [
    { idx: 1, label: '훅', color: '#EF4444', verdict: 'good', assessment: '가격 메리트를 강력하게 어필. 스크립트와 텍스트 오버레이가 시너지를 내서 초반 이탈을 효과적으로 막고 있어요.', suggestion: '' },
    { idx: 2, label: '고민공감', color: '#F97316', verdict: 'good', assessment: '타겟의 실제 고민과 정확히 맞닿아 있어요. 몰입도 62로 공감 구간치곤 잘 잡힌 편이에요.', suggestion: '' },
    { idx: 3, label: '차별화', color: '#3B82F6', verdict: 'warning', assessment: '혜택 표현이 추상적이에요. "좋아요" 수준에서 멈춰서 와닿는 게 약해요.', suggestion: '구체적 수치(예: 2주 만에 30% 개선)를 추가하면 전환율이 올라갈 거예요.' },
    { idx: 4, label: '시연', color: '#10B981', verdict: 'good', assessment: '제품 사용법이 시각적으로 명확하게 전달되고 있어요. 몰입도 78로 높게 유지.', suggestion: '' },
    { idx: 5, label: 'CTA', color: '#EC4899', verdict: 'bad', assessment: '몰입도가 35로 매우 낮아요. 시청자의 시선을 다시 끌어오지 못하고 있어요.', suggestion: 'CTA 직전에 강력한 시각적 강조를 추가하세요.' },
  ];
  const verdictDot = { good: 'text-emerald-400', warning: 'text-amber-400', bad: 'text-red-400' };
  const verdictBg = { good: 'bg-emerald-50/50 border-emerald-100/60', warning: 'bg-amber-50/50 border-amber-100/60', bad: 'bg-red-50/30 border-red-100/60' };

  return (
    <div className="space-y-2 p-1">
      {items.map((item, i) => (
        <motion.div
          key={i}
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ delay: 0.15 + i * 0.1, duration: 0.35 }}
          className={`rounded-xl border p-3 ${verdictBg[item.verdict as keyof typeof verdictBg]}`}
        >
          <div className="flex items-center gap-2 mb-1">
            <span className={`text-[6px] ${verdictDot[item.verdict as keyof typeof verdictDot]}`}>●</span>
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md" style={{ backgroundColor: `${item.color}12`, color: item.color }}>
              {item.idx}. {item.label}
            </span>
          </div>
          <p className="text-[11px] text-gray-600 leading-relaxed ml-3">{item.assessment}</p>
          {item.suggestion && (
            <p className="text-[10px] text-gray-400 mt-1 ml-3">→ {item.suggestion}</p>
          )}
        </motion.div>
      ))}
    </div>
  );
}

/* ── 3. 광고 분석 목업 ──────────────── */
function AdAnalysisMockup() {
  return (
    <div className="space-y-3 p-1">
      {/* 타겟 하이라이트 */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}
        className="rounded-xl bg-violet-50/80 border border-violet-100/60 p-3"
      >
        <p className="text-[10px] text-violet-500 mb-0.5">타겟</p>
        <p className="text-xs font-semibold text-violet-900">20대 후반~30대 초반 여성, 디저트에 관심 있는 직장인</p>
        <p className="text-[10px] text-violet-600 mt-1">25~35세 · 여성 · 고민: 건강한 간식 찾기, 가격 대비 품질</p>
      </motion.div>

      {/* 셀링 + 소구 KV 카드 */}
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
        className="rounded-xl bg-gray-50/80 border border-gray-100/60 p-3 space-y-2"
      >
        <div className="flex items-baseline gap-2 text-[10px]">
          <span className="text-gray-400 font-medium w-14 shrink-0">핵심 약속</span>
          <span className="text-gray-700 font-semibold">딸기 100% 수제 프리미엄 푸딩</span>
        </div>
        <div className="flex items-baseline gap-2 text-[10px]">
          <span className="text-gray-400 font-medium w-14 shrink-0">차별화</span>
          <span className="text-gray-700">일반 편의점 푸딩과 달리 100% 생딸기 사용</span>
        </div>
        <div className="flex items-baseline gap-2 text-[10px]">
          <span className="text-gray-400 font-medium w-14 shrink-0">소구 포인트</span>
          <div className="flex gap-1 flex-wrap">
            {[{ l: '효능/효과', c: 5 }, { l: '성분/원료', c: 3 }, { l: '할인/혜택', c: 2 }].map((a, i) => (
              <span key={i} className="px-1.5 py-0.5 rounded-md bg-white border border-gray-100 text-[9px] text-gray-600">
                {a.l} <span className="text-gray-300">{a.c}</span>
              </span>
            ))}
          </div>
        </div>
      </motion.div>

      {/* 2×2 그리드 카드 */}
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
        className="grid grid-cols-2 gap-2"
      >
        {[
          { label: '주요 관심사', text: '맛, 식감, 건강한 간식, 디저트', color: 'text-indigo-600' },
          { label: '효과적인 키워드', text: '쫀득하다, 부드럽다, 고소하다', color: 'text-indigo-600' },
          { label: '구매 결정 요인', text: '즉각적 반응, 차별성, 할인 혜택', color: 'text-indigo-600' },
          { label: '이탈 요인', text: '평범해 보일 때, 차별점이 약할 때', color: 'text-indigo-600' },
        ].map((card, i) => (
          <div key={i} className="rounded-xl bg-gray-50/80 border border-gray-100/60 p-2.5">
            <p className={`text-[9px] font-semibold ${card.color} mb-1`}>{card.label}</p>
            <p className="text-[10px] text-gray-700 leading-relaxed">{card.text}</p>
          </div>
        ))}
      </motion.div>

      {/* 정량 지표 */}
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }}
        className="flex items-center justify-around py-2 rounded-xl bg-gray-50/80 border border-gray-100/60"
      >
        {[{ label: '컷 수', value: '18' }, { label: '평균 컷', value: '1.8s' }, { label: '첫 등장', value: '1.2s' }, { label: '노출률', value: '85%' }].map((s, i) => (
          <div key={i} className="text-center">
            <p className="text-sm font-bold text-gray-900 tabular-nums">{s.value}</p>
            <p className="text-[9px] text-gray-400">{s.label}</p>
          </div>
        ))}
      </motion.div>
    </div>
  );
}

/* ── 4. 종합 리포트 목업 ──────────────── */
function ReportMockup() {
  return (
    <div className="space-y-3 p-1">
      {/* 시장 & 타겟 */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}>
        <p className="text-[11px] text-gray-700 leading-[1.8]">
          <span className="font-semibold text-gray-900">딸기 푸딩</span>은 푸드 {'>'} 디저트 카테고리 제품으로,{' '}
          <span className="font-semibold text-gray-900">20대 후반~30대 초반 여성, 디저트에 관심 있는 직장인</span>을 타겟으로 합니다.
        </p>
      </motion.div>

      {/* Stat */}
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="flex items-center justify-around py-2.5 rounded-xl bg-gray-50/80 border border-gray-100/60"
      >
        {[{ label: '길이', value: '32s' }, { label: '블록', value: '5' }, { label: '컷', value: '18' }, { label: '노출률', value: '85%' }].map((s, i) => (
          <div key={i} className="text-center">
            <p className="text-sm font-bold text-gray-900 tabular-nums">{s.value}</p>
            <p className="text-[9px] text-gray-400">{s.label}</p>
          </div>
        ))}
      </motion.div>

      {/* 잘된 점 / 개선 */}
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }} className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-gray-50/80 border border-gray-100/60 p-2.5">
          <p className="text-[10px] font-semibold text-emerald-600 mb-1.5">잘된 점</p>
          <div className="space-y-1">
            <p className="text-[10px] text-gray-700 flex gap-1"><span className="text-emerald-400 text-[6px] mt-1">●</span> 초반 훅에서 가격 어필 효과적</p>
            <p className="text-[10px] text-gray-700 flex gap-1"><span className="text-emerald-400 text-[6px] mt-1">●</span> 시연이 구체적이고 시각적</p>
          </div>
        </div>
        <div className="rounded-xl bg-gray-50/80 border border-gray-100/60 p-2.5">
          <p className="text-[10px] font-semibold text-amber-600 mb-1.5">개선 포인트</p>
          <div className="space-y-1">
            <p className="text-[10px] text-gray-700 flex gap-1"><span className="text-amber-400 text-[6px] mt-1">●</span> 중후반부 몰입도 하락</p>
            <p className="text-[10px] text-gray-700 flex gap-1"><span className="text-amber-400 text-[6px] mt-1">●</span> CTA 몰입도 35로 낮음</p>
          </div>
        </div>
      </motion.div>

      {/* 블록별 진단 컴팩트 */}
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="rounded-xl bg-gray-50/80 border border-gray-100/60 p-2.5 space-y-0 divide-y divide-gray-100/60">
        {[
          { idx: 1, label: '훅', color: '#EF4444', dot: 'text-emerald-400', text: '가격 메리트 강력 어필' },
          { idx: 3, label: '차별화', color: '#3B82F6', dot: 'text-amber-400', text: '혜택 표현 추상적' },
          { idx: 5, label: 'CTA', color: '#EC4899', dot: 'text-red-400', text: '몰입도 35로 낮음' },
        ].map((c, i) => (
          <div key={i} className="flex items-start gap-1.5 py-1.5 first:pt-0 last:pb-0">
            <span className={`${c.dot} text-[6px] shrink-0 mt-1`}>●</span>
            <span className="text-[10px] font-medium px-1 py-0.5 rounded-md shrink-0" style={{ backgroundColor: `${c.color}12`, color: c.color }}>{c.idx}. {c.label}</span>
            <span className="text-[10px] text-gray-600">{c.text}</span>
          </div>
        ))}
      </motion.div>

      {/* 넥스트 액션 */}
      <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.65 }} className="rounded-xl bg-indigo-50/80 border border-indigo-100/60 p-3">
        <p className="text-[10px] font-medium text-indigo-500 mb-1">넥스트 액션</p>
        <p className="text-[11px] text-indigo-900 flex gap-2"><span className="text-indigo-400 font-semibold">1</span> 혜택 구간에 구체적 수치 추가</p>
        <p className="text-[11px] text-indigo-900 flex gap-2"><span className="text-indigo-400 font-semibold">2</span> CTA 직전 시각적 강조 삽입</p>
        <p className="text-[11px] text-indigo-900 flex gap-2"><span className="text-indigo-400 font-semibold">3</span> 중반부 서브훅으로 재점화</p>
      </motion.div>
    </div>
  );
}

/* ── Feature 정의 ────────────────────── */

interface Feature {
  key: string;
  title: string;
  desc: string;
  points: string[];
  visual: React.ReactNode;
}

/* ── Main ────────────────────────────── */

export default function FeaturesSection() {
  const { ref, visible } = useScrollReveal();
  const { t } = useTranslation();
  const [activeIdx, setActiveIdx] = useState(0);

  const features: Feature[] = [
    {
      key: 'timeline',
      title: t('features.timeline.title', '타임라인 분석'),
      desc: t('features.timeline.desc', '영상의 서사 흐름을 블록 단위로 시각화'),
      points: [
        '훅부터 CTA까지 각 구간의 역할을 컬러 코딩으로 한눈에',
        '몰입도 곡선으로 시청자가 어디서 빠지는지 포착',
        '타임라인에 마우스를 올리면 해당 구간 상세 분석으로 이동',
        '편집 리듬(컷 수, 평균 길이) 정량 지표 제공',
      ],
      visual: <TimelineMockup />,
    },
    {
      key: 'diagnosis',
      title: t('features.diagnosis.title', '블록별 진단'),
      desc: t('features.diagnosis.desc', '각 구간을 역할에 맞게 평가'),
      points: [
        '블록 타입(훅, 시연, CTA 등)에 맞는 관점으로 현황 평가',
        '잘된 점과 개선 제안을 구간별로 분리',
        '"블록 3" 클릭 시 해당 영상 구간 즉시 재생',
        'verdict(양호/주의/개선필요)로 빠른 스캔 가능',
      ],
      visual: <BlockDiagnosisMockup />,
    },
    {
      key: 'adAnalysis',
      title: t('features.adAnalysis.title', '광고 분석'),
      desc: t('features.adAnalysis.desc', '타겟 · 셀링 · 소구 · 훅 · 연출을 한 눈에'),
      points: [
        'AI가 영상 속 단서로 타겟 오디언스를 역추론',
        '핵심 약속, 차별화 포인트, 소구 유형 분류',
        '효과적인 키워드 · 구매 결정 요인 · 이탈 요인 분석',
        '편집 페이스, 제품 노출률 등 정량 지표 제공',
      ],
      visual: <AdAnalysisMockup />,
    },
    {
      key: 'report',
      title: t('features.report.title', '종합 리포트'),
      desc: t('features.report.desc', '마케터를 위한 원페이지 분석 보고서'),
      points: [
        '시장 · 타겟 · 콘텐츠 구조를 서술형으로 종합',
        '잘된 점 / 개선 포인트를 팩트 중심으로 정리',
        '블록별 진단을 컴팩트하게 요약',
        '넥스트 액션 — 다음 제작 시 바로 적용할 것',
      ],
      visual: <ReportMockup />,
    },
  ];

  const active = features[activeIdx];

  // 스와이프 지원
  const touchStartX = useRef(0);
  const handleTouchStart = (e: React.TouchEvent) => { touchStartX.current = e.touches[0].clientX; };
  const handleTouchEnd = (e: React.TouchEvent) => {
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    if (Math.abs(dx) > 50) {
      setActiveIdx(prev => dx < 0 ? Math.min(prev + 1, features.length - 1) : Math.max(prev - 1, 0));
    }
  };

  return (
    <section id="features" className="py-24 sm:py-32 bg-white">
      <div className="max-w-5xl mx-auto px-6" ref={ref}>

        {/* 헤더 */}
        <div className={`text-center mb-14 transition-all duration-700 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'}`}>
          <span className="text-xs font-medium tracking-widest uppercase text-gray-400">Features</span>
          <h2 className="mt-3 text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight">{t('features.title')}</h2>
          <p className="mt-3 text-base text-gray-500 max-w-lg mx-auto">{t('features.description')}</p>
        </div>

        <div className={`transition-all duration-700 delay-200 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'}`}>
          {/* 탭 */}
          <div className="flex gap-2 mb-8 overflow-x-auto pb-1 scrollbar-none">
            {features.map((f, i) => (
              <button
                key={f.key}
                onClick={() => setActiveIdx(i)}
                className={`shrink-0 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  activeIdx === i
                    ? 'bg-gray-900 text-white shadow-sm'
                    : 'bg-gray-50 text-gray-500 border border-gray-100 hover:bg-gray-100'
                }`}
              >
                {f.title}
              </button>
            ))}
          </div>

          {/* 콘텐츠 — 2컬럼, 스와이프 */}
          <div
            className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8 items-start"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            {/* 좌: 설명 */}
            <AnimatePresence mode="wait">
              <motion.div
                key={active.key + '-text'}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.3 }}
                className="lg:sticky lg:top-28"
              >
                <h3 className="text-2xl font-bold text-gray-900 tracking-tight mb-2">{active.title}</h3>
                <p className="text-sm text-gray-500 mb-6">{active.desc}</p>
                <ul className="space-y-3">
                  {active.points.map((point, i) => (
                    <motion.li
                      key={i}
                      initial={{ opacity: 0, x: -8 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: 0.15 + i * 0.08 }}
                      className="flex gap-2.5 text-sm text-gray-700 leading-relaxed"
                    >
                      <span className="text-indigo-400 shrink-0 mt-1.5 text-[6px]">●</span>
                      <span>{point}</span>
                    </motion.li>
                  ))}
                </ul>
              </motion.div>
            </AnimatePresence>

            {/* 우: 미니 목업 — 고정 높이 */}
            <AnimatePresence mode="wait">
              <motion.div
                key={active.key + '-visual'}
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.97 }}
                transition={{ duration: 0.3 }}
                className={`rounded-2xl bg-white border border-gray-200/60 p-4 shadow-sm overflow-y-auto ${MOCKUP_HEIGHT}`}
              >
                {active.visual}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* 진행 인디케이터 */}
          <div className="flex justify-center gap-1.5 mt-8">
            {features.map((_, i) => (
              <button
                key={i}
                onClick={() => setActiveIdx(i)}
                className={`h-1.5 rounded-full transition-all ${activeIdx === i ? 'bg-gray-900 w-6' : 'bg-gray-200 w-1.5'}`}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
