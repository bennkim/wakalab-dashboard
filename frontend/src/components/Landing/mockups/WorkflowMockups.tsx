import { MOCK } from './MockupData';

const MOCK_WRAPPER = "mt-4 mx-auto w-full max-w-[220px] h-32 rounded-xl bg-white/70 backdrop-blur-sm border border-gray-200/60 p-3 flex flex-col justify-center";

/* ── 01 분석: 미니 타임라인 ── */
export function WorkflowAnalysisMini() {
  const total = MOCK.duration;
  return (
    <div className={`${MOCK_WRAPPER} space-y-2`}>
      <div className="flex h-3 rounded-md overflow-hidden">
        {MOCK.blocks.map((b, i) => (
          <div key={i} style={{ width: `${((b.time_range[1] - b.time_range[0]) / total) * 100}%`, backgroundColor: b.color }} className="flex items-center justify-center">
            <span className="text-[6px] text-white font-medium">{b.label}</span>
          </div>
        ))}
      </div>
      <div className="flex gap-1 flex-wrap justify-center">
        {MOCK.blocks.map((b, i) => (
          <span key={i} className="text-[8px] px-1 py-0.5 rounded-md" style={{ backgroundColor: `${b.color}15`, color: b.color }}>
            {b.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ── 02 비교: 좌우 분할 ── */
export function WorkflowCompareMini() {
  const { a, b } = MOCK.compare;
  return (
    <div className={MOCK_WRAPPER}>
      <div className="grid grid-cols-2 gap-2">
        <div className="text-center p-2 rounded-lg bg-indigo-50/80 border border-indigo-100/60">
          <p className="text-[9px] font-medium text-indigo-600">A</p>
          <p className="text-[10px] font-bold text-gray-900 tabular-nums">{a.hookScore}</p>
          <p className="text-[8px] text-gray-400">훅 점수</p>
        </div>
        <div className="text-center p-2 rounded-lg bg-gray-50/80 border border-gray-100/60">
          <p className="text-[9px] font-medium text-gray-500">B</p>
          <p className="text-[10px] font-bold text-gray-900 tabular-nums">{b.hookScore}</p>
          <p className="text-[8px] text-gray-400">훅 점수</p>
        </div>
      </div>
    </div>
  );
}

/* ── 03 진단: 잘된점/개선점 ── */
export function WorkflowCoachingMini() {
  return (
    <div className={`${MOCK_WRAPPER} space-y-1.5`}>
      {MOCK.improvements.slice(0, 2).map((item, i) => (
        <div key={i} className="flex items-start gap-1.5">
          <span className="text-[6px] mt-1 text-amber-400">●</span>
          <p className="text-[9px] text-gray-600 leading-snug">{item.fact}</p>
        </div>
      ))}
      {MOCK.strengths.slice(0, 1).map((item, i) => (
        <div key={i} className="flex items-start gap-1.5">
          <span className="text-[6px] mt-1 text-emerald-400">●</span>
          <p className="text-[9px] text-gray-600 leading-snug">{item.fact}</p>
        </div>
      ))}
    </div>
  );
}

/* ── 04 리포트: 종합 요약 미니 ── */
export function WorkflowScriptMini() {
  return (
    <div className={`${MOCK_WRAPPER} space-y-1.5`}>
      <div className="flex items-center justify-around text-center">
        {[
          { label: '길이', value: `${MOCK.duration}s` },
          { label: '블록', value: `${MOCK.blocks.length}` },
          { label: '노출률', value: `${MOCK.exposurePct}%` },
        ].map((s, i) => (
          <div key={i}>
            <p className="text-[10px] font-bold text-gray-900 tabular-nums">{s.value}</p>
            <p className="text-[7px] text-gray-400">{s.label}</p>
          </div>
        ))}
      </div>
      <div className="rounded-md bg-indigo-50/80 border border-indigo-100/60 p-1.5">
        <p className="text-[8px] text-indigo-700">1. 혜택 구간에 수치 추가</p>
        <p className="text-[8px] text-indigo-700">2. CTA 긴급성 강화</p>
      </div>
    </div>
  );
}
