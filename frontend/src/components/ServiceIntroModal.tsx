import { useState, useEffect, useCallback } from 'react';
import {
  Microscope,
  ArrowLeftRight,
  Radar,
  ArrowRight,
  Upload,
  BarChart3,
  Sparkles,
  Zap,
  Eye,
  TrendingUp,
  CheckCircle,
  Play,
} from 'lucide-react';
import { Dialog, DialogContent } from './ui/dialog';

interface ServiceIntroModalProps {
  onClose: () => void;
}

/* ── Step 2: 인터랙티브 분석 데모 ── */

type DemoPhase = 'idle' | 'dropped' | 'analyzing' | 'done';

const ANALYSIS_STEPS = [
  { label: '음성 인식', duration: 500 },
  { label: '장면 분할', duration: 400 },
  { label: '후킹 분석', duration: 500 },
  { label: '소구점 추출', duration: 400 },
  { label: '구조 점수', duration: 400 },
  { label: '레시피 생성', duration: 600 },
];

function AnalyzeDemo() {
  const [phase, setPhase] = useState<DemoPhase>('idle');
  const [currentStep, setCurrentStep] = useState(0);

  const run = useCallback(() => {
    setPhase('dropped');
    setTimeout(() => {
      setPhase('analyzing');
      setCurrentStep(0);
    }, 700);
  }, []);

  // 자동 시작
  useEffect(() => {
    const t = setTimeout(run, 800);
    return () => clearTimeout(t);
  }, [run]);

  // 단계 진행
  useEffect(() => {
    if (phase !== 'analyzing') return;
    if (currentStep >= ANALYSIS_STEPS.length) {
      setPhase('done');
      return;
    }
    const t = setTimeout(() => setCurrentStep((s) => s + 1), ANALYSIS_STEPS[currentStep]!.duration);
    return () => clearTimeout(t);
  }, [phase, currentStep]);

  const progress = phase === 'analyzing'
    ? Math.round((currentStep / ANALYSIS_STEPS.length) * 100)
    : phase === 'done' ? 100 : 0;

  return (
    <div className="bg-gray-50 rounded-xl overflow-hidden">
      {/* 미니 브라우저 바 */}
      <div className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100/80">
        <div className="w-2 h-2 rounded-full bg-red-300" />
        <div className="w-2 h-2 rounded-full bg-amber-300" />
        <div className="w-2 h-2 rounded-full bg-green-300" />
        <span className="ml-2 text-[8px] text-gray-400">wakalab.io</span>
      </div>

      <div className="p-4" style={{ minHeight: 180 }}>
        {phase === 'idle' && (
          <div className="flex flex-col items-center justify-center h-[160px]">
            <div className="border-2 border-dashed border-gray-200 rounded-lg p-6 text-center cursor-pointer" onClick={run}>
              <Upload className="w-6 h-6 text-gray-300 mx-auto mb-2" />
              <p className="text-[11px] text-gray-400">영상을 드롭하세요</p>
            </div>
          </div>
        )}

        {phase === 'dropped' && (
          <div className="flex flex-col items-center justify-center h-[160px] animate-pulse">
            <div className="w-12 h-12 bg-gray-900 rounded-xl flex items-center justify-center mb-2">
              <Play className="w-5 h-5 text-white ml-0.5" />
            </div>
            <p className="text-[11px] text-gray-500">딸기_푸딩_리뷰.mp4</p>
          </div>
        )}

        {phase === 'analyzing' && (
          <div className="h-[160px] flex flex-col justify-center">
            <div className="flex items-center gap-2 mb-3">
              <Sparkles className="w-4 h-4 text-blue-500" />
              <span className="text-xs font-medium text-gray-700">AI 분석 중</span>
              <span className="ml-auto text-xs font-bold text-gray-900">{progress}%</span>
            </div>
            <div className="h-1.5 bg-gray-200 rounded-full overflow-hidden mb-3">
              <div className="h-full bg-gray-900 rounded-full transition-all duration-400" style={{ width: `${progress}%` }} />
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {ANALYSIS_STEPS.map((s, i) => (
                <div key={s.label} className={`flex items-center gap-1 px-2 py-1 rounded text-[9px] ${
                  i < currentStep ? 'bg-emerald-50 text-emerald-600' : i === currentStep ? 'bg-blue-50 text-blue-600' : 'text-gray-300'
                }`}>
                  {i < currentStep ? <CheckCircle className="w-2.5 h-2.5" /> : i === currentStep ? <div className="w-2.5 h-2.5 border border-blue-400 border-t-transparent rounded-full animate-spin" /> : null}
                  {s.label}
                </div>
              ))}
            </div>
          </div>
        )}

        {phase === 'done' && (
          <div className="h-[160px] flex flex-col justify-center">
            <div className="flex items-center gap-2 mb-3">
              <CheckCircle className="w-4 h-4 text-emerald-500" />
              <span className="text-xs font-semibold text-gray-900">분석 완료!</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-white rounded-lg p-2 text-center shadow-sm">
                <p className="text-[9px] text-gray-400">구조 점수</p>
                <p className="text-lg font-bold text-gray-900">87</p>
              </div>
              <div className="bg-white rounded-lg p-2 text-center shadow-sm">
                <p className="text-[9px] text-gray-400">훅 강도</p>
                <p className="text-lg font-bold text-emerald-600">강력</p>
              </div>
              <div className="bg-white rounded-lg p-2 text-center shadow-sm">
                <p className="text-[9px] text-gray-400">소구점</p>
                <p className="text-lg font-bold text-gray-900">5개</p>
              </div>
            </div>
            <div className="flex gap-1.5 mt-2 justify-center">
              {['먹방', 'ASMR', '푸드'].map((t) => (
                <span key={t} className="px-2 py-0.5 bg-white rounded text-[9px] text-gray-500 shadow-sm">{t}</span>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Step 3: 비교 분석 인터랙티브 ── */

function CompareDemo() {
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setRevealed(true), 1000);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="bg-gray-50 rounded-xl p-4">
      <div className="flex gap-3 mb-3">
        {[
          { label: '영상 A', score: 87, color: 'border-blue-200 bg-blue-50' },
          { label: '영상 B', score: 62, color: 'border-gray-200 bg-white' },
        ].map((c) => (
          <div key={c.label} className={`flex-1 p-3 rounded-lg border ${c.color} text-center transition-all duration-700 ${revealed ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'}`}>
            <p className="text-[10px] text-gray-500 mb-0.5">{c.label}</p>
            <p className="text-xl font-bold text-gray-900">{c.score}</p>
          </div>
        ))}
      </div>
      <div className={`space-y-1.5 transition-all duration-700 delay-500 ${revealed ? 'opacity-100' : 'opacity-0'}`}>
        {['훅 강도: A 강력 vs B 보통', '소구점: A 5개 vs B 3개', 'AI 개선 포인트 3건'].map((item) => (
          <div key={item} className="flex items-center gap-2 text-[10px] text-gray-600 bg-white rounded-lg px-3 py-1.5">
            <CheckCircle className="w-3 h-3 text-emerald-400 shrink-0" />
            {item}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ── Step 4: 레이더 인터랙티브 ── */

function RadarDemo() {
  const [channels, setChannels] = useState<number[]>([]);

  useEffect(() => {
    const timers = [
      setTimeout(() => setChannels([0]), 600),
      setTimeout(() => setChannels([0, 1]), 1200),
      setTimeout(() => setChannels([0, 1, 2]), 1800),
    ];
    return () => timers.forEach(clearTimeout);
  }, []);

  const items = [
    { platform: 'YouTube', name: '@strawberry_cook', color: 'bg-red-500', videos: 12 },
    { platform: 'TikTok', name: '@beauty_lab', color: 'bg-gray-900', videos: 28 },
    { platform: 'Instagram', name: '@food_daily', color: 'bg-gradient-to-br from-purple-500 to-pink-500', videos: 9 },
  ];

  return (
    <div className="bg-gray-50 rounded-xl p-4 space-y-2">
      {items.map((ch, i) => (
        <div
          key={ch.name}
          className={`flex items-center gap-3 bg-white rounded-lg px-3 py-2 transition-all duration-500 ${
            channels.includes(i) ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-4'
          }`}
        >
          <div className={`w-7 h-7 ${ch.color} rounded-lg flex items-center justify-center`}>
            <span className="text-white text-[10px] font-bold">{ch.platform[0]}</span>
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-medium text-gray-900 truncate">{ch.name}</p>
            <p className="text-[9px] text-gray-400">{ch.platform}</p>
          </div>
          <span className="text-[10px] text-gray-500">{ch.videos}개 영상</span>
        </div>
      ))}
    </div>
  );
}

/* ── Steps 정의 ── */

const STEPS = [
  {
    key: 'welcome',
    icon: null,
    iconBg: '',
    iconColor: '',
    title: '와카랩에 오신 것을 환영합니다',
    subtitle: '숏폼 영상의 구조를 AI로 분석하고,\n경쟁사와 비교해서 더 잘 되는 영상을 만드세요.',
  },
  {
    key: 'analyze',
    icon: Microscope,
    iconBg: 'bg-blue-50',
    iconColor: 'text-blue-600',
    title: '영상을 넣으면, AI가 분석합니다',
    subtitle: '파일이나 URL을 넣으면 AI가 구조를 분석하고\n성과의 원인을 레시피로 정리합니다.',
  },
  {
    key: 'compare',
    icon: ArrowLeftRight,
    iconBg: 'bg-violet-50',
    iconColor: 'text-violet-600',
    title: '잘 되는 영상과 비교하세요',
    subtitle: '내 영상과 경쟁사 영상을 나란히 놓고\nAI가 공통점과 차이점을 분석합니다.',
  },
  {
    key: 'radar',
    icon: Radar,
    iconBg: 'bg-amber-50',
    iconColor: 'text-amber-600',
    title: '경쟁사 채널을 모니터링하세요',
    subtitle: 'YouTube, TikTok, Instagram 채널을 등록하면\n새 영상이 올라올 때마다 확인할 수 있습니다.',
  },
  {
    key: 'start',
    icon: null,
    iconBg: '',
    iconColor: '',
    title: '지금 바로 시작하세요',
    subtitle: '무료로 5회 분석할 수 있습니다.\n영상을 업로드하고 AI 분석을 경험해보세요.',
  },
];

/* ── Modal ── */

export default function ServiceIntroModal({ onClose }: ServiceIntroModalProps) {
  const [step, setStep] = useState(0);
  const current = STEPS[step]!;
  const isLast = step === STEPS.length - 1;
  const Icon = current.icon as React.ElementType | null;

  return (
    <Dialog open onOpenChange={(v) => { if (!v) onClose(); }}>
      <DialogContent className="max-w-md p-0 overflow-hidden">
        {/* Progress bar */}
        <div className="h-1 bg-gray-100">
          <div
            className="h-full bg-gray-900 transition-all duration-500"
            style={{ width: `${((step + 1) / STEPS.length) * 100}%` }}
          />
        </div>

        <div className="p-7 sm:p-8 flex flex-col" style={{ height: 560 }}>
          {/* Icon */}
          <div className="flex justify-center mb-5">
            {Icon ? (
              <div className={`w-12 h-12 ${current.iconBg} rounded-2xl flex items-center justify-center`}>
                <Icon className={`w-6 h-6 ${current.iconColor}`} />
              </div>
            ) : (
              <img src="/wakalab-logo.svg" alt="WakaLab" className="w-32 h-12" />
            )}
          </div>

          {/* Title & Subtitle */}
          <div className="text-center mb-5">
            <h2 className="text-lg font-bold text-gray-900 mb-1.5">{current.title}</h2>
            <p className="text-sm text-gray-500 leading-relaxed whitespace-pre-line">{current.subtitle}</p>
          </div>

          {/* Step-specific interactive content */}
          {current.key === 'welcome' && (
            <div className="space-y-2.5">
              {[
                { icon: Microscope, label: 'AI 영상 분석', desc: '구조·후킹·소구점 자동 분석' },
                { icon: ArrowLeftRight, label: '비교 분석', desc: '경쟁사 영상과 나란히 비교' },
                { icon: Radar, label: '레이더', desc: '경쟁사 채널 실시간 모니터링' },
              ].map((f) => {
                const FIcon = f.icon;
                return (
                  <div key={f.label} className="flex items-center gap-3 p-3 rounded-xl bg-gray-50">
                    <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center shadow-sm">
                      <FIcon className="w-4 h-4 text-gray-700" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{f.label}</p>
                      <p className="text-[11px] text-gray-500">{f.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {current.key === 'analyze' && (
            <div>
              <AnalyzeDemo key={step} />
            </div>
          )}

          {current.key === 'compare' && (
            <div>
              <CompareDemo key={step} />
            </div>
          )}

          {current.key === 'radar' && (
            <div>
              <RadarDemo key={step} />
            </div>
          )}

          {current.key === 'start' && (
            <div className="grid grid-cols-3 gap-2">
              {[
                { icon: Zap, label: '후킹 분석' },
                { icon: Eye, label: '소구점' },
                { icon: BarChart3, label: '구조 점수' },
                { icon: TrendingUp, label: '성과 예측' },
                { icon: Sparkles, label: 'AI 코칭' },
                { icon: ArrowLeftRight, label: '비교 분석' },
              ].map((item) => {
                const IIcon = item.icon;
                return (
                  <div key={item.label} className="flex flex-col items-center gap-1 p-2.5 bg-gray-50 rounded-xl">
                    <IIcon className="w-4 h-4 text-gray-600" />
                    <span className="text-[10px] font-medium text-gray-600">{item.label}</span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex-1" />

          {/* Navigation */}
          <div className="flex items-center gap-3">
            {step > 0 && (
              <button
                onClick={() => setStep(step - 1)}
                className="px-4 py-2.5 text-sm font-medium text-gray-500 hover:text-gray-900 transition-colors"
              >
                이전
              </button>
            )}
            <button
              onClick={() => isLast ? onClose() : setStep(step + 1)}
              className="flex-1 flex items-center justify-center gap-1.5 py-3 bg-gray-900 text-white text-sm font-medium rounded-full hover:bg-gray-800 transition-colors"
            >
              {isLast ? '시작하기' : '다음'}
              {!isLast && <ArrowRight className="w-4 h-4" />}
            </button>
          </div>

          {/* Step dots */}
          <div className="flex justify-center gap-1.5 mt-4">
            {STEPS.map((_, i) => (
              <button
                key={i}
                onClick={() => setStep(i)}
                className={`w-2 h-2 rounded-full transition-all duration-300 ${
                  i === step ? 'bg-gray-900 w-5' : 'bg-gray-200 hover:bg-gray-300'
                }`}
              />
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
