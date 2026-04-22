import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FileText, Users, Building2, Sparkles, Video, BarChart3 } from 'lucide-react';
import { useScrollReveal } from '../../hooks/useScrollReveal';

type CaseKey = 'team' | 'agency' | 'creator' | 'exec';

const CASE_KEYS: CaseKey[] = ['team', 'agency', 'creator', 'exec'];

export default function CollaborationSection() {
  const { ref, visible } = useScrollReveal();
  const { t } = useTranslation();
  const [active, setActive] = useState<CaseKey>('team');
  const [pulse, setPulse] = useState(0);

  // 리포트 카드 좌↔우 펄스 (3초 주기, visible일 때만)
  useEffect(() => {
    if (!visible) return;
    setPulse(0);
    const id = setInterval(() => setPulse(p => p + 1), 3000);
    return () => clearInterval(id);
  }, [active, visible]);

  const cases: Record<CaseKey, {
    badge: string;
    title: string;
    desc: string;
    leftLabel: string;
    leftSub: string;
    rightLabel: string;
    rightSub: string;
    leftIcon: typeof Users;
    rightIcon: typeof Users;
    leftBubble: string;
    rightBubble: string;
    problem: string;
    solve: string;
  }> = {
    team: {
      badge: t('collab.team_badge'),
      title: t('collab.team_title'),
      desc: t('collab.team_desc'),
      leftLabel: t('collab.team_left_label'),
      leftSub: t('collab.team_left_sub'),
      rightLabel: t('collab.team_right_label'),
      rightSub: t('collab.team_right_sub'),
      leftIcon: Sparkles,
      rightIcon: Users,
      leftBubble: t('collab.team_left_bubble'),
      rightBubble: t('collab.team_right_bubble'),
      problem: t('collab.team_problem'),
      solve: t('collab.team_solve'),
    },
    agency: {
      badge: t('collab.agency_badge'),
      title: t('collab.agency_title'),
      desc: t('collab.agency_desc'),
      leftLabel: t('collab.agency_left_label'),
      leftSub: t('collab.agency_left_sub'),
      rightLabel: t('collab.agency_right_label'),
      rightSub: t('collab.agency_right_sub'),
      leftIcon: Users,
      rightIcon: Building2,
      leftBubble: t('collab.agency_left_bubble'),
      rightBubble: t('collab.agency_right_bubble'),
      problem: t('collab.agency_problem'),
      solve: t('collab.agency_solve'),
    },
    creator: {
      badge: t('collab.creator_badge'),
      title: t('collab.creator_title'),
      desc: t('collab.creator_desc'),
      leftLabel: t('collab.creator_left_label'),
      leftSub: t('collab.creator_left_sub'),
      rightLabel: t('collab.creator_right_label'),
      rightSub: t('collab.creator_right_sub'),
      leftIcon: Users,
      rightIcon: Video,
      leftBubble: t('collab.creator_left_bubble'),
      rightBubble: t('collab.creator_right_bubble'),
      problem: t('collab.creator_problem'),
      solve: t('collab.creator_solve'),
    },
    exec: {
      badge: t('collab.exec_badge'),
      title: t('collab.exec_title'),
      desc: t('collab.exec_desc'),
      leftLabel: t('collab.exec_left_label'),
      leftSub: t('collab.exec_left_sub'),
      rightLabel: t('collab.exec_right_label'),
      rightSub: t('collab.exec_right_sub'),
      leftIcon: Users,
      rightIcon: BarChart3,
      leftBubble: t('collab.exec_left_bubble'),
      rightBubble: t('collab.exec_right_bubble'),
      problem: t('collab.exec_problem'),
      solve: t('collab.exec_solve'),
    },
  };

  const c = cases[active];
  const LeftIcon = c.leftIcon;
  const RightIcon = c.rightIcon;
  const flowRight = pulse % 2 === 0;

  return (
    <section className="py-20 sm:py-28 bg-white">
      <div className="max-w-5xl mx-auto px-6" ref={ref}>
        <div className={`text-center mb-12 transition-all duration-700 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'}`}>
          <span className="text-xs font-medium tracking-widest uppercase text-gray-400">
            {t('collab.eyebrow')}
          </span>
          <h2 className="mt-3 text-3xl sm:text-4xl font-bold text-gray-900 tracking-tight">
            {t('collab.title')}
          </h2>
          <p className="mt-4 text-base text-gray-500 max-w-2xl mx-auto leading-relaxed">
            {t('collab.subtitle')}
          </p>
        </div>

        {/* 케이스 토글 — 4개 */}
        <div className={`flex justify-center gap-2 mb-10 flex-wrap transition-all duration-700 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'}`}>
          {CASE_KEYS.map((key) => (
            <button
              key={key}
              onClick={() => setActive(key)}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                active === key
                  ? 'bg-gray-900 text-white shadow-sm'
                  : 'bg-gray-50 text-gray-500 border border-gray-100 hover:bg-gray-100'
              }`}
            >
              {cases[key].badge}
            </button>
          ))}
        </div>

        {/* 다이어그램 */}
        <div className={`rounded-2xl border border-gray-200/60 bg-white/70 backdrop-blur-sm p-8 sm:p-12 shadow-sm transition-all duration-700 ${visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'}`}>
          <div className="text-center mb-8">
            <h3 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">{c.title}</h3>
            <p className="mt-2 text-sm text-gray-500 max-w-xl mx-auto leading-relaxed">{c.desc}</p>
          </div>

          {/* 문제 → 해결 배너 */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-8 max-w-2xl mx-auto">
            <div key={`prob-${active}`} className="rounded-xl bg-red-50/60 border border-red-100/60 p-3 animate-[fadeIn_0.4s_ease-out]">
              <p className="text-[10px] font-semibold text-red-400 mb-1">문제</p>
              <p className="text-xs text-gray-700 leading-relaxed">{c.problem}</p>
            </div>
            <div key={`sol-${active}`} className="rounded-xl bg-emerald-50/60 border border-emerald-100/60 p-3 animate-[fadeIn_0.4s_ease-out_0.1s_both]">
              <p className="text-[10px] font-semibold text-emerald-500 mb-1">WakaLab으로 해결</p>
              <p className="text-xs text-gray-700 leading-relaxed">{c.solve}</p>
            </div>
          </div>

          {/* 페르소나 다이어그램 */}
          <div className="relative grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-6 sm:gap-8 max-w-3xl mx-auto">
            <div key={`l-${active}`} className="flex flex-col items-center text-center animate-[fadeIn_0.5s_ease-out]">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white/70 backdrop-blur-sm border border-gray-200/60 shadow-sm flex items-center justify-center mb-3">
                <LeftIcon className="w-7 h-7 text-gray-700" strokeWidth={1.5} />
              </div>
              <div className="text-sm font-semibold text-gray-900">{c.leftLabel}</div>
              <div className="text-xs text-gray-400 mt-0.5">{c.leftSub}</div>
              <div className="mt-3 px-3 py-2 rounded-xl bg-gray-50/80 border border-gray-100/60 text-xs text-gray-600 text-center">
                "{c.leftBubble}"
              </div>
            </div>

            <div className="relative hidden sm:flex h-32 w-32 sm:h-40 sm:w-48 items-center justify-center">
              <div className="absolute top-1/2 left-0 right-0 h-px bg-gradient-to-r from-transparent via-gray-300 to-transparent" />
              <div
                key={`pulse-${active}-${pulse}`}
                className={`absolute top-1/2 -translate-y-1/2 ${flowRight ? 'animate-[slideRight_3s_ease-in-out_infinite]' : 'animate-[slideLeft_3s_ease-in-out_infinite]'}`}
              >
                <div className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-900 text-white text-[11px] font-medium shadow-lg">
                  <FileText className="w-3.5 h-3.5" strokeWidth={2} />
                  {t('collab.report_label')}
                </div>
              </div>
            </div>

            <div key={`r-${active}`} className="flex flex-col items-center text-center animate-[fadeIn_0.5s_ease-out]">
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-white/70 backdrop-blur-sm border border-gray-200/60 shadow-sm flex items-center justify-center mb-3">
                <RightIcon className="w-7 h-7 text-gray-700" strokeWidth={1.5} />
              </div>
              <div className="text-sm font-semibold text-gray-900">{c.rightLabel}</div>
              <div className="text-xs text-gray-400 mt-0.5">{c.rightSub}</div>
              <div className="mt-3 px-3 py-2 rounded-xl bg-gray-50/80 border border-gray-100/60 text-xs text-gray-600 text-center">
                "{c.rightBubble}"
              </div>
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-gray-100 text-center">
            <p className="text-sm text-gray-600">
              <span className="font-semibold text-gray-900">{t('collab.outcome_label')}</span>
              {' '}— {t('collab.outcome_desc')}
            </p>
          </div>
        </div>

        {/* 케이스 인디케이터 */}
        <div className="flex justify-center gap-1.5 mt-6">
          {CASE_KEYS.map((key, i) => (
            <button
              key={i}
              onClick={() => setActive(key)}
              className={`h-1.5 rounded-full transition-all ${active === key ? 'bg-gray-900 w-6' : 'bg-gray-200 w-1.5'}`}
            />
          ))}
        </div>
      </div>

      <style>{`
        @keyframes slideRight {
          0% { transform: translate(-50%, -50%); opacity: 0; }
          15% { opacity: 1; }
          85% { opacity: 1; }
          100% { transform: translate(50%, -50%); opacity: 0; }
        }
        @keyframes slideLeft {
          0% { transform: translate(50%, -50%); opacity: 0; }
          15% { opacity: 1; }
          85% { opacity: 1; }
          100% { transform: translate(-50%, -50%); opacity: 0; }
        }
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </section>
  );
}
