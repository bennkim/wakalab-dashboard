import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../../lib/supabase';
import { EVENT_KEYS } from '../../lib/tracker/events';

/* ── 공통 ─────────────────────────── */

const EVENTS = EVENT_KEYS;


function DateRange({ from, to, onChange }: { from: string; to: string; onChange: (f: string, t: string) => void }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <input type="date" value={from} onChange={e => onChange(e.target.value, to)} className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
      <span className="text-gray-400">~</span>
      <input type="date" value={to} onChange={e => onChange(from, e.target.value)} className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 p-5">
      <h3 className="text-sm font-bold text-gray-900 mb-4">{title}</h3>
      {children}
    </div>
  );
}

const today = new Date().toISOString().slice(0, 10);
const thirtyAgo = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);

/* ── Tabs ─────────────────────────── */

type Tab = 'funnel' | 'retention' | 'session';

export default function AdminAnalyticsPage() {
  const [tab, setTab] = useState<Tab>('funnel');
  const tabs: { key: Tab; label: string }[] = [
    { key: 'funnel', label: '퍼널 분석' },
    { key: 'retention', label: '리텐션' },
    { key: 'session', label: '이벤트 트렌드' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-gray-900">Data Driven</h1>
        <p className="text-sm text-gray-400 mt-1">이벤트 기반 분석</p>
      </div>

      <div className="flex gap-2">
        {tabs.map(t => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              tab === t.key ? 'bg-gray-900 text-white' : 'bg-gray-50 text-gray-500 border border-gray-100 hover:bg-gray-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'funnel' && <FunnelTab />}
      {tab === 'retention' && <RetentionTab />}
      {tab === 'session' && <SessionTab />}
    </div>
  );
}

/* ── 스텝 드롭다운 (Amplitude 스타일) ── */

/* ── 검색 가능한 이벤트 드롭다운 (공통) ── */
function SearchableEventDropdown({ value, onChange, events, placeholder, allowAny }: {
  value: string | null;
  onChange: (v: string | null) => void;
  events: string[];
  placeholder?: string;
  allowAny?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const filtered = events.filter(e => !search || e.toLowerCase().includes(search.toLowerCase()));
  const display = value || (allowAny ? 'Any Active Event' : (placeholder || '이벤트 선택...'));

  return (
    <div className="relative">
      <button onClick={() => { setOpen(!open); setSearch(''); }} className="w-full text-left px-3 py-2.5 rounded-lg border border-gray-200 bg-white text-sm hover:border-indigo-300 transition-colors flex items-center justify-between">
        <span className={value ? 'text-gray-900 font-medium truncate' : 'text-gray-400'}>{display}</span>
        <svg className={`w-4 h-4 text-gray-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div className="absolute z-20 top-full left-0 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg overflow-hidden">
            <div className="p-1.5 border-b border-gray-100">
              <input
                autoFocus
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="검색..."
                className="w-full px-2 py-1.5 text-sm bg-gray-50 rounded-md border-none focus:outline-none"
              />
            </div>
            <div className="max-h-48 overflow-y-auto py-1">
              {allowAny && (
                <button onClick={() => { onChange(null); setOpen(false); }} className={`w-full text-left px-3 py-1.5 text-sm hover:bg-indigo-50 ${!value ? 'bg-indigo-50 text-indigo-700 font-medium' : 'text-gray-700'}`}>
                  Any Active Event
                </button>
              )}
              {filtered.map(evt => (
                <button key={evt} onClick={() => { onChange(evt); setOpen(false); }} className={`w-full text-left px-3 py-1.5 text-sm hover:bg-indigo-50 ${evt === value ? 'bg-indigo-50 text-indigo-700 font-medium' : 'text-gray-700'}`}>
                  {evt}
                </button>
              ))}
              {filtered.length === 0 && <p className="text-xs text-gray-400 px-3 py-2">결과 없음</p>}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function StepDropdown({ index, value, onChange, onRemove, events }: {
  index: number;
  value: string;
  onChange: (evt: string) => void;
  onRemove: () => void;
  events: string[];
}) {
  return (
    <div className="flex items-center gap-2">
      {index > 0 && (
        <div className="flex flex-col items-center -my-1">
          <div className="w-px h-3 bg-gray-200" />
          <span className="text-[10px] text-gray-400 my-0.5">then</span>
          <div className="w-px h-3 bg-gray-200" />
        </div>
      )}
      <div className="flex items-center gap-2 flex-1">
        <span className="w-6 h-6 rounded-full bg-indigo-500 text-white text-xs font-bold flex items-center justify-center shrink-0">{index + 1}</span>
        <div className="flex-1">
          <SearchableEventDropdown value={value || null} onChange={v => onChange(v || '')} events={events} />
        </div>
        {index > 0 && (
          <button onClick={onRemove} className="text-gray-300 hover:text-red-500 transition-colors shrink-0">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        )}
      </div>
    </div>
  );
}

/* ── 퍼널 분석 ────────────────────── */

/* ── 퀵 퍼널 프리셋 ── */
interface FunnelPreset {
  key: string;
  label: string;
  description: string;
  steps: string[];
}

const FUNNEL_PRESETS: FunnelPreset[] = [
  {
    key: 'signup',
    label: '회원가입 퍼널',
    description: '랜딩 → CTA → 로그인 → 가입 완료',
    steps: ['System_Page_View', 'Landing_Hero_CTA_Btn_Click', 'Auth_Login_Complete', 'Auth_Signup_Complete'],
  },
  {
    key: 'analysis_full',
    label: '분석 완료 퍼널',
    description: '분석 시작 → 대기 → 완료 → 리포트 진입',
    steps: ['Analyze_Job_Start', 'Analyze_Job_Waiting_Page_View', 'Analyze_Job_Complete', 'Report_Page_View'],
  },
  {
    key: 'upload_to_result',
    label: '업로드 → 결과 확인',
    description: '파일 업로드 → 분석 완료 → 탭 전환',
    steps: ['Analyze_Upload_Btn_Click', 'Analyze_Job_Complete', 'Report_Tab_Btn_Click'],
  },
  {
    key: 'url_to_result',
    label: 'URL 분석 → 결과 확인',
    description: 'URL 제출 → 분석 완료 → 탭 전환',
    steps: ['Analyze_URL_Input_Submit', 'Analyze_Job_Complete', 'Report_Tab_Btn_Click'],
  },
  {
    key: 'landing_to_analyze',
    label: '랜딩 → 첫 분석',
    description: '랜딩 방문 → CTA → 로그인 → 분석 시작',
    steps: ['System_Page_View', 'Landing_Hero_CTA_Btn_Click', 'Auth_Login_Complete', 'Analyze_Job_Start'],
  },
  {
    key: 'report_engagement',
    label: '리포트 활용도',
    description: '리포트 진입 → 탭 전환 → 블록 클릭',
    steps: ['Report_Page_View', 'Report_Tab_Btn_Click', 'Report_Block_Link_Click'],
  },
  {
    key: 'compare_flow',
    label: '비교 분석 퍼널',
    description: '분석 완료 → 비교 시작 → 비교 완료',
    steps: ['Analyze_Job_Complete', 'Compare_Start_Btn_Click', 'Compare_Complete'],
  },
  {
    key: 'chat_engagement',
    label: '채팅 상담 퍼널',
    description: '문의 제출 or 채팅 열기 → 메시지 전송',
    steps: ['Contact_Form_Submit', 'Chat_Open', 'Chat_Message_Send'],
  },
  {
    key: 'custom',
    label: '직접 설정',
    description: '이벤트를 직접 선택합니다',
    steps: [],
  },
];

const INITIAL_STEPS = FUNNEL_PRESETS[0].steps;

function FunnelTab() {
  const [from, setFrom] = useState(thirtyAgo);
  const [to, setTo] = useState(today);
  const [selectedPreset, setSelectedPreset] = useState<string>(FUNNEL_PRESETS[0].key);
  const [steps, setSteps] = useState<string[]>(INITIAL_STEPS);
  const [presetOpen, setPresetOpen] = useState(false);
  const [data, setData] = useState<any[]>([]);
  const [eventSummary, setEventSummary] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const activeSteps = steps.filter(Boolean);

  const fetchFunnel = useCallback(async () => {
    if (activeSteps.length < 2) { setData([]); return; }
    setLoading(true);
    const { data: rows } = await supabase.rpc('admin_funnel_analysis', {
      step_events: activeSteps, date_from: from, date_to: to, window_hours: 168,
    });
    setData(rows || []);
    setLoading(false);
  }, [activeSteps.join(','), from, to]);

  const fetchSummary = useCallback(async () => {
    const { data: rows } = await supabase.rpc('admin_event_summary', { date_from: from, date_to: to });
    setEventSummary(rows || []);
  }, [from, to]);

  useEffect(() => { fetchFunnel(); fetchSummary(); }, [fetchFunnel, fetchSummary]);

  const updateStep = (idx: number, evt: string) => {
    setSteps(prev => { const arr = [...prev]; arr[idx] = evt; return arr; });
    setSelectedPreset('custom');
  };
  const removeStep = (idx: number) => {
    setSteps(prev => prev.filter((_, i) => i !== idx));
    setSelectedPreset('custom');
  };
  const addStep = () => {
    setSteps(prev => [...prev, '']);
    setSelectedPreset('custom');
  };

  const maxUnique = data.length > 0 ? data[0].unique_count : 1;
  const overallConv = data.length >= 2 && data[0].unique_count > 0
    ? ((data[data.length - 1].unique_count / data[0].unique_count) * 100).toFixed(1)
    : null;

  const applyPreset = (key: string) => {
    setSelectedPreset(key);
    setPresetOpen(false);
    const preset = FUNNEL_PRESETS.find(p => p.key === key);
    if (preset && preset.key !== 'custom') {
      setSteps([...preset.steps]);
    }
  };

  const currentPreset = FUNNEL_PRESETS.find(p => p.key === selectedPreset);

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 flex-wrap">
        <DateRange from={from} to={to} onChange={(f, t) => { setFrom(f); setTo(t); }} />

        {/* 퀵 퍼널 프리셋 드롭다운 */}
        <div className="relative">
          <button
            onClick={() => setPresetOpen(!presetOpen)}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-sm hover:border-indigo-300 transition-colors"
          >
            <span className="text-gray-900 font-medium">{currentPreset?.label || '퍼널 선택'}</span>
            <svg className={`w-4 h-4 text-gray-400 transition-transform ${presetOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
          </button>
          {presetOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setPresetOpen(false)} />
              <div className="absolute z-20 top-full left-0 mt-1 w-72 bg-white border border-gray-200 rounded-xl shadow-lg py-1 max-h-80 overflow-y-auto">
                {FUNNEL_PRESETS.map(preset => (
                  <button
                    key={preset.key}
                    onClick={() => applyPreset(preset.key)}
                    className={`w-full text-left px-3 py-2.5 hover:bg-indigo-50 transition-colors ${selectedPreset === preset.key ? 'bg-indigo-50' : ''}`}
                  >
                    <p className={`text-sm font-medium ${selectedPreset === preset.key ? 'text-indigo-700' : 'text-gray-900'}`}>{preset.label}</p>
                    <p className="text-[11px] text-gray-400 mt-0.5">{preset.description}</p>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <div className="flex gap-4">
        {/* 좌: 퍼널 스텝 빌더 (1/4) */}
        <div className="w-80 shrink-0">
          <Card title="퍼널 스텝">
            <div className="space-y-0">
              {steps.map((evt, i) => (
                <StepDropdown
                  key={i}
                  index={i}
                  value={evt}
                  onChange={(v) => updateStep(i, v)}
                  onRemove={() => removeStep(i)}
                  events={EVENTS}
                />
              ))}
            </div>
            <button
              onClick={addStep}
              className="mt-3 flex items-center gap-1.5 text-xs text-indigo-500 hover:text-indigo-700 font-medium transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>
              스텝 추가
            </button>
          </Card>
        </div>

        {/* 우: 차트 + 테이블 (3/4) */}
        <div className="flex-1 min-w-0 space-y-4">
      <Card title={overallConv ? `퍼널 — 전체 전환율 ${overallConv}%` : '퍼널'}>
        {loading ? (
          <p className="text-sm text-gray-400">로딩중...</p>
        ) : data.length < 2 ? (
          <p className="text-sm text-gray-400">{activeSteps.length < 2 ? '최소 2개 스텝을 선택하세요' : '데이터 없음'}</p>
        ) : (
          <div>
            {/* 막대 그래프 */}
            <div className="flex items-end gap-2 mb-6" style={{ height: '200px' }}>
              {data.map((row, i) => {
                const height = maxUnique > 0 ? (row.unique_count / maxUnique) * 100 : 0;
                const prevUnique = i > 0 ? data[i - 1].unique_count : row.unique_count;
                const stepConv = i > 0 && prevUnique > 0 ? ((row.unique_count / prevUnique) * 100).toFixed(1) : null;
                const convColor = stepConv
                  ? Number(stepConv) >= 50 ? 'text-emerald-500' : Number(stepConv) >= 20 ? 'text-amber-500' : 'text-red-500'
                  : '';
                return (
                  <div key={i} className="flex-1 flex flex-col items-center h-full">
                    {/* 상단: 전환율 화살표 */}
                    <div className="h-6 flex items-center">
                      {stepConv && (
                        <span className={`text-[11px] font-bold ${convColor}`}>{stepConv}%</span>
                      )}
                    </div>
                    {/* 수치 */}
                    <span className="text-xs font-bold text-gray-900 tabular-nums mb-1">{row.unique_count}</span>
                    {/* 막대 — 남은 공간 채움 */}
                    <div className="flex-1 w-full flex justify-center">
                      <div
                        className="w-full max-w-[56px] rounded-t-lg transition-all duration-500"
                        style={{
                          height: `${Math.max(height, 3)}%`,
                          marginTop: 'auto',
                          backgroundColor: i === 0 ? '#6366f1' : `rgba(99, 102, 241, ${0.3 + (height / 100) * 0.7})`,
                        }}
                      />
                    </div>
                    {/* 라벨 */}
                    <div className="mt-2 text-center">
                      <span className="text-[10px] text-gray-500 leading-tight block truncate max-w-[80px]">{row.event_type}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* 상세 테이블 */}
            <div className="border-t border-gray-100 pt-3">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-gray-400">
                    <th className="text-left pb-2">스텝</th>
                    <th className="text-right pb-2">Unique</th>
                    <th className="text-right pb-2">Total</th>
                    <th className="text-right pb-2">전환율</th>
                    <th className="text-right pb-2">드롭오프</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((row, i) => {
                    const prevUnique = i > 0 ? data[i - 1].unique_count : row.unique_count;
                    const convRate = i > 0 && prevUnique > 0 ? ((row.unique_count / prevUnique) * 100).toFixed(1) : '-';
                    const dropoff = i > 0 ? prevUnique - row.unique_count : 0;
                    return (
                      <tr key={i} className="border-t border-gray-50">
                        <td className="py-2 text-gray-700 font-medium">{row.step_index}. {row.event_type}</td>
                        <td className="py-2 text-right tabular-nums">{row.unique_count}</td>
                        <td className="py-2 text-right tabular-nums text-gray-400">{row.total_count}</td>
                        <td className="py-2 text-right font-semibold text-indigo-600">{convRate}{convRate !== '-' && '%'}</td>
                        <td className="py-2 text-right text-red-400">{dropoff > 0 ? `-${dropoff}` : '-'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Card>

      {/* 이벤트 요약 */}
      <Card title="이벤트 요약">
        <div className="max-h-64 overflow-y-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-400 border-b">
                <th className="pb-2">이벤트</th>
                <th className="pb-2 text-right">Unique</th>
                <th className="pb-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {eventSummary.map((row: any, i: number) => (
                <tr key={i} className="border-b border-gray-50">
                  <td className="py-2 text-gray-700">{row.event_type}</td>
                  <td className="py-2 text-right font-medium">{row.unique_count}</td>
                  <td className="py-2 text-right font-medium">{row.total_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
        </div>{/* flex-1 */}
      </div>{/* flex */}
    </div>
  );
}

/* ── 리텐션 ───────────────────────── */

function RetentionTab() {
  const [from, setFrom] = useState(thirtyAgo);
  const [to, setTo] = useState(today);
  const [period, setPeriod] = useState<'day' | 'week'>('day');
  const [startingEvent, setStartingEvent] = useState<string | null>('Auth_Login_Complete');
  const [returnEvent, setReturnEvent] = useState<string | null>(null);
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const { data: rows } = await supabase.rpc('admin_retention_analysis', {
      period, cohort_from: from, cohort_to: to, max_periods: period === 'week' ? 8 : 14,
      starting_event: startingEvent, return_event: returnEvent,
    });
    setData(rows || []);
    setLoading(false);
  }, [period, from, to, startingEvent, returnEvent]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const cohorts = [...new Set(data.map(r => r.cohort_date))].sort();
  const maxOffset = Math.max(0, ...data.map(r => r.period_offset));

  // 리텐션 그래프 데이터: 각 offset별 평균 리텐션율
  const graphData = Array.from({ length: maxOffset + 1 }, (_, offset) => {
    const rows = data.filter(r => r.period_offset === offset);
    const rates = rows.map(r => r.cohort_size > 0 ? (r.retained_count / r.cohort_size) * 100 : 0);
    const avg = rates.length > 0 ? Math.round(rates.reduce((a, b) => a + b, 0) / rates.length) : 0;
    return { label: period === 'day' ? `D${offset}` : `W${offset}`, pct: avg };
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 flex-wrap">
        <DateRange from={from} to={to} onChange={(f, t) => { setFrom(f); setTo(t); }} />
        <div className="flex gap-1">
          {(['day', 'week'] as const).map(p => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={`text-xs px-3 py-1.5 rounded-lg font-medium ${period === p ? 'bg-gray-900 text-white' : 'bg-gray-50 text-gray-500 border border-gray-100'}`}
            >
              {p === 'day' ? 'Daily' : 'Weekly'}
            </button>
          ))}
        </div>
      </div>

      <div className="flex gap-4">
        {/* 좌: 이벤트 설정 */}
        <div className="w-80 shrink-0">
          <Card title="리텐션 이벤트">
            <div className="space-y-4">
              <div>
                <p className="text-[10px] text-gray-400 mb-1.5">Starting event</p>
                <SearchableEventDropdown value={startingEvent} onChange={setStartingEvent} events={EVENTS} placeholder="코호트 기준 이벤트" />
              </div>
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <div className="w-px h-3 bg-gray-200" />
                  <span className="text-[10px] text-gray-400">then</span>
                </div>
                <p className="text-[10px] text-gray-400 mb-1.5">Return event</p>
                <SearchableEventDropdown value={returnEvent} onChange={setReturnEvent} events={EVENTS} placeholder="재방문 기준 이벤트" allowAny />
              </div>
            </div>
          </Card>
        </div>

        {/* 우: 그래프 + 데이터 */}
        <div className="flex-1 min-w-0 space-y-4">

      {/* 리텐션 그래프 */}
      {!loading && graphData.length > 1 && (
        <Card title="평균 리텐션 커브">
          <div className="h-48">
            <svg viewBox={`0 0 ${graphData.length * 50} 120`} className="w-full h-full" preserveAspectRatio="none">
              <defs>
                <linearGradient id="retGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity={0.15} />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
              </defs>
              {/* 영역 */}
              <path
                d={graphData.map((d, i) => `${i === 0 ? 'M' : 'L'}${i * 50 + 25},${110 - d.pct * 1.1}`).join(' ')
                  + ` L${(graphData.length - 1) * 50 + 25},110 L25,110 Z`}
                fill="url(#retGrad)"
              />
              {/* 라인 */}
              <path
                d={graphData.map((d, i) => `${i === 0 ? 'M' : 'L'}${i * 50 + 25},${110 - d.pct * 1.1}`).join(' ')}
                fill="none" stroke="#6366f1" strokeWidth="2.5"
              />
              {/* 포인트 + 라벨 */}
              {graphData.map((d, i) => (
                <g key={i}>
                  <circle cx={i * 50 + 25} cy={110 - d.pct * 1.1} r="3.5" fill="#6366f1" />
                  <text x={i * 50 + 25} y={110 - d.pct * 1.1 - 8} textAnchor="middle" fontSize="9" fill="#6366f1" fontWeight="bold">{d.pct}%</text>
                  <text x={i * 50 + 25} y={120} textAnchor="middle" fontSize="8" fill="#9ca3af">{d.label}</text>
                </g>
              ))}
            </svg>
          </div>
        </Card>
      )}

      {/* 코호트 테이블 */}
      <Card title={`코호트 테이블 (${period === 'day' ? 'Daily' : 'Weekly'})`}>
        {loading ? (
          <p className="text-sm text-gray-400">로딩중...</p>
        ) : cohorts.length === 0 ? (
          <p className="text-sm text-gray-400">데이터 없음</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="text-xs w-full">
              <thead>
                <tr className="text-gray-400">
                  <th className="text-left pb-2 pr-3">코호트</th>
                  <th className="text-right pb-2 pr-3">유저</th>
                  {Array.from({ length: maxOffset + 1 }, (_, i) => (
                    <th key={i} className="text-center pb-2 px-1">{period === 'day' ? `D${i}` : `W${i}`}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cohorts.map(cohort => {
                  const rows = data.filter(r => r.cohort_date === cohort);
                  const size = rows[0]?.cohort_size || 0;
                  return (
                    <tr key={cohort} className="border-t border-gray-50">
                      <td className="py-1.5 pr-3 text-gray-600">{cohort}</td>
                      <td className="py-1.5 pr-3 text-right font-medium text-gray-700">{size}</td>
                      {Array.from({ length: maxOffset + 1 }, (_, i) => {
                        const row = rows.find(r => r.period_offset === i);
                        const pct = row && size > 0 ? Math.round((row.retained_count / size) * 100) : 0;
                        const bg = pct >= 50 ? 'bg-indigo-100 text-indigo-700' : pct >= 20 ? 'bg-indigo-50 text-indigo-600' : pct > 0 ? 'bg-gray-50 text-gray-500' : 'text-gray-300';
                        return (
                          <td key={i} className={`py-1.5 px-1 text-center font-medium rounded ${bg}`}>
                            {pct > 0 ? `${pct}%` : '-'}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
        </div>{/* flex-1 */}
      </div>{/* flex */}
    </div>
  );
}

/* ── 세션 ──────────────────────────── */

const LINE_COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316'];
const SESSION_DEFAULT_EVENTS = ['Analyze_Job_Start', 'Auth_Login_Complete', 'Report_Page_View'];

function SessionTab() {
  const [from, setFrom] = useState(thirtyAgo);
  const [to, setTo] = useState(today);
  const [granularity, setGranularity] = useState<'day' | 'week' | 'month'>('day');
  const [metric, setMetric] = useState<'unique' | 'total'>('unique');
  const [selectedEvents, setSelectedEvents] = useState<string[]>(SESSION_DEFAULT_EVENTS);
  const [trendData, setTrendData] = useState<Record<string, any[]>>({});
  const [loading, setLoading] = useState(false);

  const addEvent = (evt: string) => {
    if (!selectedEvents.includes(evt)) setSelectedEvents(prev => [...prev, evt]);
  };
  const removeEvent = (idx: number) => {
    setSelectedEvents(prev => prev.filter((_, i) => i !== idx));
  };

  const fetchTrends = useCallback(async () => {
    if (selectedEvents.length === 0) { setTrendData({}); return; }
    setLoading(true);
    const results: Record<string, any[]> = {};
    await Promise.all(selectedEvents.map(async (evt) => {
      const { data } = await supabase.rpc('admin_event_daily_trend', { target_event: evt, date_from: from, date_to: to });
      results[evt] = data || [];
    }));
    setTrendData(results);
    setLoading(false);
  }, [selectedEvents.join(','), from, to]);

  useEffect(() => { fetchTrends(); }, [fetchTrends]);

  // 모든 날짜 합치기 + granularity 적용
  const chartData = (() => {
    const allDays = new Set<string>();
    Object.values(trendData).forEach(rows => rows.forEach(r => allDays.add(r.day)));
    const sorted = [...allDays].sort();

    if (granularity === 'day') {
      return sorted.map(day => {
        const point: Record<string, any> = { label: day.slice(5) }; // MM-DD
        selectedEvents.forEach(evt => {
          const row = trendData[evt]?.find(r => r.day === day);
          point[evt] = row ? (metric === 'unique' ? row.unique_count : row.total_count) : 0;
        });
        return point;
      });
    }

    // week / month 집계
    const buckets = new Map<string, Record<string, number>>();
    sorted.forEach(day => {
      const d = new Date(day);
      let key: string;
      if (granularity === 'week') {
        const weekStart = new Date(d);
        weekStart.setDate(d.getDate() - d.getDay());
        key = weekStart.toISOString().slice(5, 10);
      } else {
        key = day.slice(0, 7); // YYYY-MM
      }
      if (!buckets.has(key)) buckets.set(key, {});
      const bucket = buckets.get(key)!;
      selectedEvents.forEach(evt => {
        const row = trendData[evt]?.find(r => r.day === day);
        const val = row ? (metric === 'unique' ? row.unique_count : row.total_count) : 0;
        bucket[evt] = (bucket[evt] || 0) + val;
      });
    });
    return [...buckets.entries()].map(([label, vals]) => ({ label, ...vals }));
  })();

  const maxVal = Math.max(1, ...chartData.flatMap(p => selectedEvents.map(e => (p as any)[e] || 0)));

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 flex-wrap">
        <DateRange from={from} to={to} onChange={(f, t) => { setFrom(f); setTo(t); }} />
        <div className="flex gap-1">
          {(['day', 'week', 'month'] as const).map(g => (
            <button key={g} onClick={() => setGranularity(g)} className={`text-xs px-3 py-1.5 rounded-lg font-medium ${granularity === g ? 'bg-gray-900 text-white' : 'bg-gray-50 text-gray-500 border border-gray-100'}`}>
              {g === 'day' ? 'Daily' : g === 'week' ? 'Weekly' : 'Monthly'}
            </button>
          ))}
        </div>
        <div className="flex gap-1">
          {(['unique', 'total'] as const).map(m => (
            <button key={m} onClick={() => setMetric(m)} className={`text-xs px-3 py-1.5 rounded-lg font-medium ${metric === m ? 'bg-indigo-500 text-white' : 'bg-gray-50 text-gray-500 border border-gray-100'}`}>
              {m === 'unique' ? 'Unique' : 'Total'}
            </button>
          ))}
        </div>
      </div>

      <div className="flex gap-4">
        {/* 좌: 이벤트 선택 */}
        <div className="w-80 shrink-0">
          <Card title="이벤트 선택">
            {/* 선택된 이벤트 */}
            <div className="space-y-1.5 mb-3">
              {selectedEvents.map((evt, i) => (
                <div key={i} className="flex items-center gap-2">
                  <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: LINE_COLORS[i % LINE_COLORS.length] }} />
                  <span className="text-xs text-gray-700 truncate flex-1">{evt}</span>
                  <button onClick={() => removeEvent(i)} className="text-gray-300 hover:text-red-500 text-sm">×</button>
                </div>
              ))}
            </div>
            {/* 추가 */}
            <SearchableEventDropdown
              value={null}
              onChange={v => { if (v) addEvent(v); }}
              events={EVENTS.filter(e => !selectedEvents.includes(e))}
              placeholder="+ 이벤트 추가"
            />
          </Card>
        </div>

        {/* 우: 선 그래프 + 데이터 테이블 */}
        <div className="flex-1 min-w-0 space-y-4">
          <Card title={`이벤트 트렌드 (${metric === 'unique' ? 'Unique' : 'Total'})`}>
            {loading ? (
              <p className="text-sm text-gray-400">로딩중...</p>
            ) : chartData.length === 0 ? (
              <p className="text-sm text-gray-400">이벤트를 선택하세요</p>
            ) : (
              <div>
                {/* SVG 선 그래프 */}
                <div className="h-56 mb-4">
                  <svg viewBox={`0 0 ${Math.max(chartData.length * 40, 200)} 140`} className="w-full h-full" preserveAspectRatio="none">
                    {/* 가로 그리드 */}
                    {[0, 25, 50, 75, 100].map(pct => (
                      <line key={pct} x1="0" y1={120 - pct * 1.1} x2={chartData.length * 40} y2={120 - pct * 1.1} stroke="#f3f4f6" strokeWidth="1" />
                    ))}
                    {/* 각 이벤트 라인 */}
                    {selectedEvents.map((evt, ei) => {
                      const color = LINE_COLORS[ei % LINE_COLORS.length];
                      const points = chartData.map((p, pi) => {
                        const val = (p as any)[evt] || 0;
                        const x = pi * 40 + 20;
                        const y = 120 - (val / maxVal) * 110;
                        return { x, y, val };
                      });
                      const pathD = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
                      return (
                        <g key={evt}>
                          <path d={pathD} fill="none" stroke={color} strokeWidth="2" />
                          {points.map((p, pi) => (
                            <circle key={pi} cx={p.x} cy={p.y} r="3" fill={color} />
                          ))}
                        </g>
                      );
                    })}
                    {/* X축 라벨 */}
                    {chartData.map((p, i) => (
                      <text key={i} x={i * 40 + 20} y={135} textAnchor="middle" fontSize="8" fill="#9ca3af">{p.label}</text>
                    ))}
                  </svg>
                </div>

                {/* 범례 */}
                <div className="flex flex-wrap gap-3 mb-4">
                  {selectedEvents.map((evt, i) => (
                    <div key={evt} className="flex items-center gap-1.5 text-xs">
                      <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: LINE_COLORS[i % LINE_COLORS.length] }} />
                      <span className="text-gray-600">{evt}</span>
                    </div>
                  ))}
                </div>

                {/* 데이터 테이블 */}
                <div className="overflow-x-auto border-t border-gray-100 pt-3">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-gray-400">
                        <th className="text-left pb-2">기간</th>
                        {selectedEvents.map((evt, i) => (
                          <th key={evt} className="text-right pb-2 px-2">
                            <span style={{ color: LINE_COLORS[i % LINE_COLORS.length] }}>{evt.split('_').slice(-2).join('_')}</span>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {chartData.slice(-10).map((p, i) => (
                        <tr key={i} className="border-t border-gray-50">
                          <td className="py-1.5 text-gray-600">{p.label}</td>
                          {selectedEvents.map(evt => (
                            <td key={evt} className="py-1.5 text-right px-2 tabular-nums font-medium">{(p as any)[evt] || 0}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </Card>
        </div>{/* flex-1 */}
      </div>{/* flex */}
    </div>
  );
}
