import { AreaChart, Area, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { motion } from 'framer-motion';
import { MOCK } from './MockupData';

/* ── Slide 1: 종합 리포트 ── */
export function AnalysisReportMockup() {
  return (
    <div className="p-4 space-y-3 h-full bg-white/70 backdrop-blur-sm">
      {/* Header */}
      <div className="flex items-center gap-2">
        <div>
          <p className="text-sm font-bold text-gray-900">{MOCK.product}</p>
          <p className="text-[10px] text-gray-400">{MOCK.brand} · {MOCK.category} · {MOCK.platform}</p>
        </div>
      </div>

      {/* Stat badges — 실제 앱 Stat 패턴 */}
      <div className="grid grid-cols-4 gap-1.5">
        {[
          { label: '길이', value: `${MOCK.duration}s` },
          { label: '블록', value: `${MOCK.blocks.length}` },
          { label: '컷', value: `${MOCK.totalCuts}` },
          { label: '노출률', value: `${MOCK.exposurePct}%` },
        ].map((s, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.2 + i * 0.08 }}
            className="text-center rounded-lg bg-gray-50/80 border border-gray-100/60 py-1.5"
          >
            <p className="text-xs font-bold text-gray-900 tabular-nums">{s.value}</p>
            <p className="text-[9px] text-gray-400">{s.label}</p>
          </motion.div>
        ))}
      </div>

      {/* InfoCard — KV 패턴 */}
      <div className="rounded-lg bg-gray-50/80 border border-gray-100/60 p-3 space-y-1.5">
        <div className="flex items-baseline gap-2 text-[10px]">
          <span className="text-gray-400 font-medium w-14 shrink-0">타겟</span>
          <span className="text-gray-700">{MOCK.audience.primary_target}</span>
        </div>
        <div className="flex items-baseline gap-2 text-[10px]">
          <span className="text-gray-400 font-medium w-14 shrink-0">소구</span>
          <div className="flex gap-1">
            {MOCK.appealSummary.map((a) => (
              <span key={a.label} className="px-1.5 py-0.5 rounded-md bg-white border border-gray-100 text-[9px] text-gray-600">
                {a.label} <span className="text-gray-300">{a.count}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* 몰입도 곡선 — indigo */}
      <div>
        <p className="text-[10px] font-medium text-gray-400 mb-1">몰입도 곡선</p>
        <div className="h-16">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={MOCK.dynamics} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
              <defs>
                <linearGradient id="heroGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity={0.2} />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="t" tick={{ fontSize: 8, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 8, fill: '#9ca3af' }} axisLine={false} tickLine={false} domain={[0, 100]} />
              <Area type="monotone" dataKey="score" stroke="#6366f1" strokeWidth={1.5} fill="url(#heroGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

/* ── Slide 2: 타임라인 분석 ── */
export function TimelineMockup() {
  const total = MOCK.duration;
  return (
    <div className="p-4 space-y-3 h-full bg-white/70 backdrop-blur-sm">
      <p className="text-xs font-bold text-gray-900">타임라인 분석</p>

      {/* 블록 컬러바 */}
      <div>
        <p className="text-[10px] text-gray-400 mb-1">설득 흐름</p>
        <div className="flex h-5 rounded-lg overflow-hidden">
          {MOCK.blocks.map((b, i) => (
            <motion.div
              key={i}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 0.6, delay: 0.1 + i * 0.08 }}
              style={{ width: `${((b.time_range[1] - b.time_range[0]) / total) * 100}%`, backgroundColor: b.color }}
              className="origin-left flex items-center justify-center"
            >
              <span className="text-[8px] text-white font-medium truncate px-0.5">{b.label}</span>
            </motion.div>
          ))}
        </div>
      </div>

      {/* 몰입도 곡선 */}
      <div>
        <p className="text-[10px] text-gray-400 mb-1">몰입도 곡선</p>
        <div className="h-14">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={MOCK.dynamics} margin={{ top: 2, right: 4, bottom: 0, left: -20 }}>
              <defs>
                <linearGradient id="tlGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity={0.2} />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis dataKey="t" tick={{ fontSize: 7, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
              <YAxis tick={false} axisLine={false} tickLine={false} domain={[0, 100]} />
              <Area type="monotone" dataKey="score" stroke="#6366f1" strokeWidth={1.5} fill="url(#tlGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 블록 리스트 */}
      <div className="space-y-1 max-h-28 overflow-y-auto">
        {MOCK.scripts.map((s, i) => (
          <div key={i} className="flex items-start gap-2 text-[10px]">
            <span className="w-10 shrink-0 text-gray-300 font-mono">{s.time_range[0]}–{s.time_range[1]}s</span>
            <span
              className="shrink-0 px-1.5 py-0.5 rounded-md text-[8px] font-medium"
              style={{ backgroundColor: `${MOCK.blocks.find((b) => b.block_type === s.block_type)?.color ?? '#6b7280'}15`, color: MOCK.blocks.find((b) => b.block_type === s.block_type)?.color ?? '#6b7280' }}
            >
              {MOCK.blocks.find((b) => b.block_type === s.block_type)?.label ?? s.block_type}
            </span>
            <span className="text-gray-600 leading-snug">{s.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Slide 3: 비교 분석 ── */
export function CompareMockup() {
  const { a, b } = MOCK.compare;
  const rows: { label: string; aVal: string; bVal: string; aWin?: boolean }[] = [
    { label: '훅 점수', aVal: String(a.hookScore), bVal: String(b.hookScore), aWin: true },
    { label: '몰입도 avg', aVal: String(a.dynamicsAvg), bVal: String(b.dynamicsAvg), aWin: true },
    { label: '블록 수', aVal: String(a.blocks), bVal: String(b.blocks) },
    { label: '노출률', aVal: `${a.exposurePct}%`, bVal: `${b.exposurePct}%`, aWin: true },
  ];

  return (
    <div className="p-4 space-y-3 h-full bg-white/70 backdrop-blur-sm">
      <p className="text-xs font-bold text-gray-900">비교 분석</p>

      {/* 두 영상 카드 */}
      <div className="grid grid-cols-2 gap-2">
        {[a, b].map((item, i) => (
          <div key={i} className={`rounded-lg border p-2 text-center ${i === 0 ? 'border-indigo-200 bg-indigo-50/50' : 'border-gray-200/60 bg-gray-50/80'}`}>
            <div className={`w-full aspect-video rounded-md mb-1.5 ${i === 0 ? 'bg-indigo-100/50' : 'bg-gray-200/50'}`} />
            <p className="text-[10px] font-medium text-gray-700">{item.name}</p>
          </div>
        ))}
      </div>

      {/* 비교 테이블 */}
      <div className="rounded-lg border border-gray-100/60 overflow-hidden">
        <div className="grid grid-cols-3 text-[9px] font-medium text-gray-400 bg-gray-50/80 px-2 py-1.5">
          <span>지표</span><span className="text-center text-indigo-600">A</span><span className="text-center">B</span>
        </div>
        {rows.map((r) => (
          <div key={r.label} className="grid grid-cols-3 text-[10px] px-2 py-1.5 border-t border-gray-50">
            <span className="text-gray-500">{r.label}</span>
            <span className={`text-center font-medium ${r.aWin ? 'text-indigo-600' : 'text-gray-700'}`}>{r.aVal}</span>
            <span className="text-center text-gray-500">{r.bVal}</span>
          </div>
        ))}
      </div>

      {/* 인사이트 — indigo */}
      <div className="p-2 rounded-lg bg-indigo-50/80 border border-indigo-100/60">
        <p className="text-[10px] text-indigo-700">A 영상이 훅 점수와 몰입도에서 우위 — 초반 클로즈업이 핵심 차이</p>
      </div>
    </div>
  );
}
