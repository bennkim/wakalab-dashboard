import { AreaChart, Area, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { motion } from 'framer-motion';
import { MOCK } from './MockupData';

/* ── Tab 0: 타임라인 분석 ── */
export function DemoTimelineMockup() {
  const total = MOCK.duration;
  return (
    <div className="p-6 space-y-4">
      <p className="text-sm font-bold text-gray-900">타임라인 분석</p>

      {/* 블록 컬러바 */}
      <div>
        <div className="flex h-7 rounded-lg overflow-hidden">
          {MOCK.blocks.map((b, i) => (
            <motion.div
              key={i}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.6, delay: 0.1 + i * 0.08 }}
              style={{ width: `${((b.time_range[1] - b.time_range[0]) / total) * 100}%`, backgroundColor: b.color }}
              className="origin-left flex items-center justify-center"
            >
              <span className="text-[10px] text-white font-medium">{b.label}</span>
            </motion.div>
          ))}
        </div>
        <div className="flex justify-between text-[9px] text-gray-300 mt-1">
          <span>0s</span><span>8s</span><span>16s</span><span>24s</span><span>32s</span>
        </div>
      </div>

      {/* 몰입도 곡선 — indigo */}
      <div>
        <p className="text-xs text-gray-400 mb-1">몰입도 곡선</p>
        <div className="h-24">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={MOCK.dynamics} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="demoTlGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity={0.2} />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="t" tick={{ fontSize: 10, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
              <YAxis tick={false} axisLine={false} tickLine={false} domain={[0, 100]} />
              <Area type="monotone" dataKey="score" stroke="#6366f1" strokeWidth={2} fill="url(#demoTlGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 블록 리스트 */}
      <div className="space-y-1.5">
        {MOCK.scripts.map((s, i) => {
          const block = MOCK.blocks.find((b) => b.block_type === s.block_type);
          return (
            <div key={i} className="flex items-start gap-2 py-1.5 border-b border-gray-50 last:border-0">
              <span className="text-xs text-gray-300 font-mono w-12 shrink-0">{s.time_range[0]}–{s.time_range[1]}s</span>
              <span
                className="shrink-0 px-1.5 py-0.5 rounded-md text-[9px] font-medium"
                style={{ backgroundColor: `${block?.color ?? '#6b7280'}15`, color: block?.color ?? '#6b7280' }}
              >
                {block?.label ?? s.block_type}
              </span>
              <span className="text-xs text-gray-600">{s.text}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ── Tab 1: 광고 분석 ── */
export function DemoFormulaMockup() {
  return (
    <div className="p-6 space-y-4">
      <p className="text-sm font-bold text-gray-900">광고 분석</p>

      {/* 타겟 */}
      <div className="rounded-xl bg-violet-50/80 border border-violet-100/60 p-3.5">
        <p className="text-[10px] text-violet-500 mb-0.5">타겟</p>
        <p className="text-sm font-semibold text-violet-900">{MOCK.audience.primary_target}</p>
      </div>

      {/* 셀링 + 소구 — KV */}
      <div className="rounded-xl bg-gray-50/80 border border-gray-100/60 p-3.5 space-y-2">
        <div className="flex items-baseline gap-2 text-xs">
          <span className="text-gray-400 font-medium w-16 shrink-0">핵심 약속</span>
          <span className="text-gray-700 font-semibold">딸기 100% 수제 프리미엄 푸딩</span>
        </div>
        <div className="flex items-baseline gap-2 text-xs">
          <span className="text-gray-400 font-medium w-16 shrink-0">소구 포인트</span>
          <div className="flex gap-1 flex-wrap">
            {MOCK.appealSummary.map((a) => (
              <span key={a.label} className="px-1.5 py-0.5 rounded-md bg-white border border-gray-100 text-[10px] text-gray-600">
                {a.label} <span className="text-gray-300">{a.count}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* 잘된 점 / 개선 포인트 */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl bg-gray-50/80 border border-gray-100/60 p-3">
          <p className="text-[10px] font-semibold text-emerald-600 mb-2">잘된 점</p>
          {MOCK.strengths.map((s, i) => (
            <div key={i} className="flex gap-1.5 mb-1.5 last:mb-0">
              <span className="text-emerald-400 shrink-0 mt-1 text-[6px]">●</span>
              <p className="text-[11px] text-gray-700 leading-relaxed">{s.fact}</p>
            </div>
          ))}
        </div>
        <div className="rounded-xl bg-gray-50/80 border border-gray-100/60 p-3">
          <p className="text-[10px] font-semibold text-amber-600 mb-2">개선 포인트</p>
          {MOCK.improvements.map((imp, i) => (
            <div key={i} className="flex gap-1.5 mb-1.5 last:mb-0">
              <span className="text-amber-400 shrink-0 mt-1 text-[6px]">●</span>
              <p className="text-[11px] text-gray-700 leading-relaxed">{imp.fact}</p>
            </div>
          ))}
        </div>
      </div>

      {/* 정량 지표 — Stat 배지 */}
      <div className="grid grid-cols-4 gap-2">
        {[
          { label: '컷 수', value: `${MOCK.totalCuts}` },
          { label: '평균 컷', value: `${MOCK.avgCutDuration}s` },
          { label: '첫 등장', value: `${MOCK.productFirstAppear}s` },
          { label: '노출률', value: `${MOCK.exposurePct}%` },
        ].map((s, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.3 + i * 0.08 }}
            className="text-center rounded-lg bg-gray-50/80 border border-gray-100/60 py-2"
          >
            <p className="text-sm font-bold text-gray-900 tabular-nums">{s.value}</p>
            <p className="text-[9px] text-gray-400">{s.label}</p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}

/* ── Tab 2: 종합 리포트 ── */
export function DemoReportMockup() {
  return (
    <div className="p-6 space-y-4">
      <p className="text-sm font-bold text-gray-900">종합 리포트</p>

      {/* 시장 & 타겟 */}
      <div className="text-xs text-gray-700 leading-[1.8]">
        <span className="font-semibold text-gray-900">{MOCK.product}</span>은 {MOCK.category} 카테고리의 제품으로,{' '}
        <span className="font-semibold text-gray-900">{MOCK.audience.primary_target}</span>을 타겟으로 합니다.
      </div>

      {/* 콘텐츠 구조 — Stat + 흐름 */}
      <div className="flex items-center justify-around py-2.5 rounded-xl bg-gray-50/80 border border-gray-100/60">
        {[
          { label: '길이', value: `${MOCK.duration}s` },
          { label: '블록', value: `${MOCK.blocks.length}` },
          { label: '컷', value: `${MOCK.totalCuts}` },
          { label: '노출률', value: `${MOCK.exposurePct}%` },
        ].map((s, i) => (
          <div key={i} className="text-center">
            <p className="text-sm font-bold text-gray-900 tabular-nums">{s.value}</p>
            <p className="text-[9px] text-gray-400">{s.label}</p>
          </div>
        ))}
      </div>

      {/* 블록 흐름 */}
      <div className="flex flex-wrap items-center gap-1">
        {MOCK.blocks.map((b, i) => (
          <span key={i} className="flex items-center">
            {i > 0 && <span className="mx-0.5 text-gray-300 text-xs">→</span>}
            <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md" style={{ backgroundColor: `${b.color}15`, color: b.color }}>
              {b.label}
            </span>
          </span>
        ))}
      </div>

      {/* 블록별 진단 — 컴팩트 */}
      <div className="rounded-xl bg-gray-50/80 border border-gray-100/60 p-3 space-y-0 divide-y divide-gray-100/60">
        {[
          { idx: 1, label: '훅', verdict: 'good', text: '가격 메리트를 강력하게 어필' },
          { idx: 2, label: '고민공감', verdict: 'good', text: '타겟의 실제 고민과 정확히 일치' },
          { idx: 4, label: '시연', verdict: 'warning', text: '혜택 표현이 추상적' },
          { idx: 5, label: 'CTA', verdict: 'bad', text: '몰입도 35로 낮음' },
        ].map((c, i) => {
          const dot = c.verdict === 'good' ? 'text-emerald-400' : c.verdict === 'warning' ? 'text-amber-400' : 'text-red-400';
          const block = MOCK.blocks.find((b) => b.label === c.label);
          return (
            <div key={i} className="flex items-start gap-2 py-2 first:pt-0 last:pb-0">
              <span className={`${dot} text-[6px] shrink-0 mt-1.5`}>●</span>
              <div>
                <span className="text-[10px] font-medium px-1 py-0.5 rounded-md" style={{ backgroundColor: `${block?.color ?? '#9CA3AF'}12`, color: block?.color ?? '#9CA3AF' }}>
                  {c.idx}. {c.label}
                </span>
                <p className="text-[11px] text-gray-600 mt-0.5">{c.text}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* 넥스트 액션 */}
      <div className="rounded-xl bg-indigo-50/80 border border-indigo-100/60 p-3">
        <p className="text-[10px] font-medium text-indigo-500 mb-1.5">넥스트 액션</p>
        <div className="space-y-1">
          <p className="text-xs text-indigo-900 flex gap-2"><span className="text-indigo-400 font-semibold">1</span> 혜택 구간에 구체적 수치 추가</p>
          <p className="text-xs text-indigo-900 flex gap-2"><span className="text-indigo-400 font-semibold">2</span> CTA에 긴급성 요소 강화</p>
        </div>
      </div>
    </div>
  );
}
