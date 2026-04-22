import { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { MessageCircle, X, Mail, Clock, CheckCircle2, Gift, MessagesSquare } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { api, getQuota, completeExtraInfo } from '../lib/api';
import type { QuotaResponse } from '../lib/api/analyze';
import { showToast } from '../hooks/useToast';
import { useAuth } from '../contexts/AuthContext';
import { trigger } from '../lib/tracker/trigger';
import ChatWidget from './ChatWidget';

/* ── 문의 폼 ── */

function ContactForm({ onSuccess, pendingInterest, onConsumePending }: { onSuccess: () => void; pendingInterest?: string | null; onConsumePending?: () => void }) {
  const { t } = useTranslation();
  const interestOptions = [
    { value: 'feedback', label: '✨ 와카랩 개선 의견' },
    { value: 'pro', label: 'WakaLab Pro' },
    { value: 'enterprise', label: 'Enterprise' },
    { value: 'api', label: t('contact.interest_api') },
    { value: 'partnership', label: t('contact.interest_partnership') },
    { value: 'other', label: t('contact.interest_other') },
  ];
  const [form, setForm] = useState({ interest_type: '', company_name: '', contact_name: '', email: '', phone: '', message: '' });

  // 이벤트 종료일: 시작 2026-04-07 + 15일
  const eventEnd = new Date(new Date('2026-04-07').getTime() + 15 * 24 * 60 * 60 * 1000);
  const eventEndStr = `${eventEnd.getMonth() + 1}월 ${eventEnd.getDate()}일`;

  // 외부에서 interest_type 사전 선택 (이벤트 배너 → feedback)
  useEffect(() => {
    if (pendingInterest) {
      setForm((p) => ({ ...p, interest_type: pendingInterest }));
      onConsumePending?.();
    }
  }, [pendingInterest, onConsumePending]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  function update(field: string, value: string) { setForm((p) => ({ ...p, [field]: value })); setError(''); }
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.interest_type || !form.company_name || !form.contact_name || !form.email || !form.message) { setError(t('contact.required_error')); return; }
    setSubmitting(true);
    try { await api.post('/contact', { ...form, phone: form.phone || null, source: 'floating_widget' }); onSuccess(); }
    catch { setError(t('contact.submit_error')); }
    finally { setSubmitting(false); }
  }
  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* 이벤트 배너 — 와카랩에 의견주기 */}
      <button
        type="button"
        onClick={() => update('interest_type', 'feedback')}
        className={`w-full text-left rounded-xl border p-3 transition-all ${
          form.interest_type === 'feedback'
            ? 'border-emerald-400 bg-emerald-50 ring-2 ring-emerald-100'
            : 'border-emerald-200 bg-gradient-to-br from-emerald-50 to-white hover:border-emerald-300'
        }`}
      >
        <div className="flex items-start gap-2.5">
          <div className="shrink-0 w-9 h-9 rounded-lg bg-gradient-to-br from-emerald-500 to-green-600 flex items-center justify-center">
            <Gift className="w-4 h-4 text-white" strokeWidth={2.5} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-bold uppercase tracking-wider">Event</span>
              <span className="text-[10px] text-emerald-700 font-medium">~{eventEndStr}</span>
            </div>
            <p className="text-sm font-bold text-gray-900">와카랩에 의견주기 ☕</p>
            <p className="text-[11px] text-gray-600 leading-snug mt-0.5">
              개선 의견 남겨주시면 <span className="font-semibold text-emerald-700">매일 추첨 스타벅스 쿠폰</span> 증정!
            </p>
          </div>
        </div>
      </button>

      <div>
        <label className="block text-xs font-medium text-gray-700 mb-1.5">{t('contact.interest_label')} <span className="text-red-500">*</span></label>
        <div className="flex flex-wrap gap-1.5">
          {interestOptions.map((o) => (
            <button key={o.value} type="button" onClick={() => update('interest_type', o.value)}
              className={`px-3 py-1 rounded-full text-xs border transition-colors ${form.interest_type === o.value ? 'bg-gray-900 text-white border-gray-900' : 'bg-white text-gray-600 border-gray-200 hover:border-gray-400'}`}>{o.label}</button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="block text-xs font-medium text-gray-700 mb-1">{t('contact.company_label')} *</label><input type="text" value={form.company_name} onChange={(e) => update('company_name', e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10" /></div>
        <div><label className="block text-xs font-medium text-gray-700 mb-1">{t('contact.name_label')} *</label><input type="text" value={form.contact_name} onChange={(e) => update('contact_name', e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10" /></div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div><label className="block text-xs font-medium text-gray-700 mb-1">{t('contact.email_label')} *</label><input type="email" value={form.email} onChange={(e) => update('email', e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10" /></div>
        <div><label className="block text-xs font-medium text-gray-700 mb-1">{t('contact.phone_label')}</label><input type="tel" value={form.phone} onChange={(e) => update('phone', e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10" /></div>
      </div>
      <div><label className="block text-xs font-medium text-gray-700 mb-1">{t('contact.message_label')} *</label><textarea rows={3} value={form.message} onChange={(e) => update('message', e.target.value)} className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gray-900/10 resize-none" /></div>
      {error && <p className="text-xs text-red-600">{error}</p>}
      <button type="submit" disabled={submitting} className="w-full py-2.5 bg-gray-900 text-white text-sm font-medium rounded-full hover:bg-gray-800 transition-colors disabled:opacity-50">{submitting ? t('contact.submitting') : t('contact.submit_button')}</button>
    </form>
  );
}

/* ── 보너스 설문 (ExtraInfoForm 플로팅 버전) ── */

function BonusSurvey({ onSuccess }: { onSuccess: () => void }) {
  const { t } = useTranslation();
  const [companyName, setCompanyName] = useState('');
  const [monthlyVideo, setMonthlyVideo] = useState('');
  const [teamSize, setTeamSize] = useState('');
  const [features, setFeatures] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const MONTHLY = [
    { value: '1_5', label: t('extraInfo.monthlyOptions.1_5', '1~5개') },
    { value: '6_20', label: t('extraInfo.monthlyOptions.6_20', '6~20개') },
    { value: '21_50', label: t('extraInfo.monthlyOptions.21_50', '21~50개') },
    { value: '50_plus', label: t('extraInfo.monthlyOptions.50_plus', '50개 이상') },
  ];
  const TEAM = [
    { value: 'solo', label: t('extraInfo.teamOptions.solo', '1명 (나 혼자)') },
    { value: '2_5', label: t('extraInfo.teamOptions.2_5', '2~5명') },
    { value: '6_15', label: t('extraInfo.teamOptions.6_15', '6~15명') },
    { value: '16_plus', label: t('extraInfo.teamOptions.16_plus', '16명 이상') },
  ];
  const FEATURES = [
    { value: 'analyze', label: t('extraInfo.featureOptions.analyze', '영상 분석') },
    { value: 'compare', label: t('extraInfo.featureOptions.compare', '경쟁사 비교') },
    { value: 'radar', label: t('extraInfo.featureOptions.radar', '레이더') },
    { value: 'guide', label: t('extraInfo.featureOptions.guide', '제작가이드') },
    { value: 'insight', label: t('extraInfo.featureOptions.insight', '인사이트') },
  ];

  function toggleFeature(f: string) {
    setFeatures((prev) => prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]);
  }

  async function handleSubmit() {
    setSubmitting(true);
    try {
      const resp = await completeExtraInfo({
        company_name: companyName || null,
        monthly_video_count: monthlyVideo || null,
        team_size: teamSize || null,
        interested_features: features,
      });
      if (resp.bonus && Object.keys(resp.bonus).length > 0) {
        showToast('🎁', 'success');
      }
      localStorage.setItem('wakalab_extra_info_shown_count', '3');
      onSuccess();
    } catch {
      showToast(t('analyze.error_generic'), 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <label className="text-xs font-medium text-gray-600 mb-1 block">{t('extraInfo.companyName', '회사명')}</label>
        <input type="text" value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder={t('extraInfo.companyNamePlaceholder', '회사명 입력')}
          className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-200" />
      </div>
      <div>
        <label className="text-xs font-medium text-gray-600 mb-2 block">{t('extraInfo.monthlyVideo', '월 평균 영상 제작 수')}</label>
        <div className="grid grid-cols-2 gap-2">
          {MONTHLY.map((o) => (
            <label key={o.value} className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer text-sm transition-colors ${monthlyVideo === o.value ? 'border-gray-900 bg-gray-50' : 'border-gray-200 hover:border-gray-300'}`}>
              <input type="radio" name="mv" checked={monthlyVideo === o.value} onChange={() => setMonthlyVideo(o.value)} className="w-3.5 h-3.5 text-gray-900 border-gray-300" />
              <span className="text-gray-600">{o.label}</span>
            </label>
          ))}
        </div>
      </div>
      <div>
        <label className="text-xs font-medium text-gray-600 mb-2 block">{t('extraInfo.teamSize', '팀 규모')}</label>
        <div className="grid grid-cols-2 gap-2">
          {TEAM.map((o) => (
            <label key={o.value} className={`flex items-center gap-2 px-3 py-2 rounded-lg border cursor-pointer text-sm transition-colors ${teamSize === o.value ? 'border-gray-900 bg-gray-50' : 'border-gray-200 hover:border-gray-300'}`}>
              <input type="radio" name="ts" checked={teamSize === o.value} onChange={() => setTeamSize(o.value)} className="w-3.5 h-3.5 text-gray-900 border-gray-300" />
              <span className="text-gray-600">{o.label}</span>
            </label>
          ))}
        </div>
      </div>
      <div>
        <label className="text-xs font-medium text-gray-600 mb-2 block">{t('extraInfo.interestedFeatures', '관심 기능')}</label>
        <div className="flex flex-wrap gap-2">
          {FEATURES.map((f) => (
            <button key={f.value} type="button" onClick={() => toggleFeature(f.value)}
              className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${features.includes(f.value) ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}>{f.label}</button>
          ))}
        </div>
      </div>
      <div className="flex items-center gap-3 pt-2">
        <button onClick={handleSubmit} disabled={submitting}
          className="flex-1 py-2.5 bg-gray-900 text-white text-sm font-medium rounded-full hover:bg-gray-800 transition-colors disabled:opacity-50">
          {submitting ? t('common.saving', '저장 중...') : t('extraInfo.submit', '입력 완료 — 보너스 받기 🎁')}
        </button>
      </div>
    </div>
  );
}

/* ── 메인 ── */

type Mode = 'contact' | 'bonus' | 'chat';

export default function FloatingContact() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const location = useLocation();
  // 리포트 페이지엔 하단에 비교/가이드 바가 있어 contact 버튼을 위로 올림
  const isReportPage = /^\/app\/jobs\//.test(location.pathname);
  const btnBottom = isReportPage ? 'bottom-24' : 'bottom-6';
  const bubbleBottom = isReportPage ? 'bottom-[152px]' : 'bottom-20';
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>('contact');
  const [submitted, setSubmitted] = useState(false);

  const [showBubble, setShowBubble] = useState(false);
  const [bubbleDismissed, setBubbleDismissed] = useState(false);

  // 문의하기 말풍선: 5회 페이지 이동마다
  const [contactBubble, setContactBubble] = useState(false);
  const navCountRef = useRef(0);

  // 이벤트 배너: 'large' (첫 접속) → 'small' (상시) — localStorage로 기억
  const [eventBubble, setEventBubble] = useState<'large' | 'small'>('small');
  const [pendingInterest, setPendingInterest] = useState<string | null>(null);
  useEffect(() => {
    const seen = localStorage.getItem('wakalab_event_banner_seen');
    if (seen !== '1') {
      setEventBubble('large');
      // 7초 후 small로 축소 + 본 적 있음 기록
      const t1 = setTimeout(() => {
        setEventBubble('small');
        localStorage.setItem('wakalab_event_banner_seen', '1');
      }, 7000);
      return () => clearTimeout(t1);
    }
  }, []);

  function handleEventBannerClick() {
    setEventBubble('small');
    localStorage.setItem('wakalab_event_banner_seen', '1');
    setPendingInterest('feedback');
    setMode('contact');
    setSubmitted(false);
    setOpen(true);
  }

  // 이벤트 종료일
  const _eventEnd = new Date(new Date('2026-04-07').getTime() + 15 * 24 * 60 * 60 * 1000);
  const eventEndStr = `${_eventEnd.getMonth() + 1}월 ${_eventEnd.getDate()}일`;

  useEffect(() => {
    navCountRef.current += 1;
    if (navCountRef.current % 5 === 0 && !open && !showBubble) {
      setContactBubble(true);
      setTimeout(() => setContactBubble(false), 5000);
    }
  }, [location.pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  // 업로드 완료 이벤트 수신 시 버튼 활성화 (계정당 1회)
  useEffect(() => {
    function handleUploadComplete() {
      if (bubbleDismissed) return;
      if (localStorage.getItem('wakalab_bonus_shown') === '1') return;
      const alreadyDone = parseInt(localStorage.getItem('wakalab_extra_info_shown_count') || '0', 10) >= 3;
      if (alreadyDone) return;
      getQuota().then((q: QuotaResponse) => {
        if (q.plan !== 'free') return;
        localStorage.setItem('wakalab_bonus_shown', '1');
        setShowBubble(true);
      }).catch(() => {});
    }
    window.addEventListener('wakalab:upload-complete', handleUploadComplete);
    return () => window.removeEventListener('wakalab:upload-complete', handleUploadComplete);
  }, [bubbleDismissed]);

  function handleBubbleClick() {
    setShowBubble(false);
    setBubbleDismissed(true);
    setMode('bonus');
    setSubmitted(false);
    setOpen(true);
  }

  function handleClose() {
    setOpen(false);
    setSubmitted(false);
    setMode('contact');
  }

  return (
    <>
      {open && mode === 'chat' && user && (
        <ChatWidget onClose={handleClose} />
      )}

      {open && mode !== 'chat' && (
        <div className={`fixed ${bubbleBottom} right-6 z-50 w-[400px] max-w-[calc(100vw-2rem)] bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden`}>
          <div className="flex items-start justify-between px-5 py-3.5 border-b border-gray-100">
            <div>
              <div className="flex items-center gap-2">
                {mode === 'bonus' && <Gift className="w-4 h-4 text-emerald-500" />}
                <p className="text-sm font-semibold text-gray-900">
                  {mode === 'bonus' ? t('extraInfo.title', '추가 정보 입력하고 보너스 받기') : t('contact.title', '문의하기')}
                </p>
              </div>
              {mode === 'contact' && (
                <div className="flex items-center gap-3 text-[10px] text-gray-400 mt-0.5">
                  <span className="flex items-center gap-1"><Mail className="w-2.5 h-2.5" /> contact@crabs.ai</span>
                  <span className="flex items-center gap-1"><Clock className="w-2.5 h-2.5" /> {t('contact.reply_time', '24시간 내 회신')}</span>
                </div>
              )}
              {mode === 'bonus' && !submitted && (
                <p className="text-[10px] text-gray-400 mt-0.5">{t('extraInfo.desc', '분석 +10회, 비교 +5회, 제작가이드 +5회 보너스!')}</p>
              )}
            </div>
            <button onClick={handleClose} className="text-gray-400 hover:text-gray-600 transition-colors mt-0.5"><X className="w-5 h-5" /></button>
          </div>
          <div className="p-5 max-h-[60vh] overflow-y-auto">
            {submitted && mode === 'contact' && (
              <div className="text-center py-8">
                <CheckCircle2 className="w-10 h-10 text-green-500 mx-auto mb-3" />
                <h3 className="text-base font-bold text-gray-900 mb-1">{t('contact.submit_success', '문의가 접수되었습니다')}</h3>
                <p className="text-xs text-gray-500 mb-4">{t('contact.reply_notice', '빠른 시일 내에 회신드리겠습니다')}</p>
                <button onClick={handleClose} className="px-5 py-2 bg-gray-900 text-white text-sm font-medium rounded-full">닫기</button>
              </div>
            )}
            {submitted && mode === 'bonus' && (
              <div className="text-center py-8">
                <Gift className="w-10 h-10 text-emerald-500 mx-auto mb-3" />
                <h3 className="text-base font-bold text-gray-900 mb-1">보너스가 지급되었습니다! 🎉</h3>
                <p className="text-xs text-gray-500 mb-4">분석 +10회, 비교 +5회, 제작가이드 +5회</p>
                <button onClick={handleClose} className="px-5 py-2 bg-gray-900 text-white text-sm font-medium rounded-full">계속 분석하기</button>
              </div>
            )}
            {!submitted && mode === 'contact' && (
              <div className="space-y-3">
                <ContactForm onSuccess={() => { setSubmitted(true); trigger('Contact_Form_Submit'); }} pendingInterest={pendingInterest} onConsumePending={() => setPendingInterest(null)} />
                {user && (
                  <button
                    onClick={() => setMode('chat')}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-gray-200 hover:bg-indigo-50 hover:border-indigo-200 transition-colors text-xs text-gray-500 font-medium"
                  >
                    <MessagesSquare className="w-3.5 h-3.5 text-indigo-400" />
                    실시간 채팅으로 상담하기
                  </button>
                )}
              </div>
            )}
            {!submitted && mode === 'bonus' && <BonusSurvey onSuccess={() => { setSubmitted(true); trigger('Survey_Bonus_Complete'); }} />}
          </div>
        </div>
      )}

      {/* 보너스 말풍선 */}
      {showBubble && !open && (
        <div className={`fixed ${bubbleBottom} right-6 z-50`}>
          <div className="bg-white border border-gray-200 rounded-full shadow-lg px-4 py-2 text-sm text-gray-700 font-medium whitespace-nowrap flex items-center gap-2">
            <Gift className="w-4 h-4 text-emerald-500" />
            설문 작성하고 보너스 받으세요!
          </div>
        </div>
      )}

      {/* 문의하기 말풍선 */}
      {contactBubble && !open && !showBubble && (
        <div className={`fixed ${bubbleBottom} right-6 z-50`}>
          <div className="bg-white border border-gray-200 rounded-full shadow-lg px-4 py-2 text-sm text-gray-700 font-medium whitespace-nowrap">
            문의하실 내용이 있으신가요? 💬
          </div>
        </div>
      )}

      {/* 이벤트 배너 — 상시 노출 (large: 첫 접속, small: 상시) */}
      {!open && !showBubble && eventBubble === 'large' && (
        <button
          type="button"
          onClick={handleEventBannerClick}
          className={`fixed ${bubbleBottom} right-6 z-50 w-[300px] text-left rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-50 via-green-50 to-emerald-100/60 shadow-xl p-4 hover:shadow-2xl hover:border-emerald-300 transition-all animate-[fadeInUp_0.5s_ease-out]`}
        >
          <div className="flex items-start gap-3">
            <div className="shrink-0 w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-green-600 flex items-center justify-center shadow">
              <Gift className="w-5 h-5 text-white" strokeWidth={2.5} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5 mb-0.5">
                <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[9px] font-bold uppercase tracking-wider">Event</span>
                <span className="text-[10px] text-emerald-700 font-medium">~{eventEndStr}</span>
              </div>
              <p className="text-sm font-bold text-gray-900">와카랩에 의견주기 ☕</p>
              <p className="text-[11px] text-gray-600 leading-snug mt-0.5">
                개선 의견 남겨주시면 <span className="font-semibold text-emerald-700">매일 추첨 스타벅스 쿠폰</span> 증정!
              </p>
              <span className="inline-block mt-1.5 text-[10px] font-semibold text-emerald-700">지금 의견 남기기 →</span>
            </div>
          </div>
        </button>
      )}
      {!open && !showBubble && !contactBubble && eventBubble === 'small' && (
        <button
          type="button"
          onClick={handleEventBannerClick}
          className={`fixed ${bubbleBottom} right-6 z-50 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-green-600 text-white text-xs font-semibold shadow-lg hover:shadow-xl hover:scale-105 transition-all whitespace-nowrap`}
        >
          <Gift className="w-3.5 h-3.5" />
          스타벅스 이벤트 진행 중!
        </button>
      )}

      {/* 플로팅 버튼 */}
      <button
        onClick={() => {
          if (open) { handleClose(); return; }
          if (showBubble) { handleBubbleClick(); return; }
          setContactBubble(false);
          setMode('contact'); setSubmitted(false); setOpen(true);
        }}
        className={`fixed ${btnBottom} right-6 z-50 w-12 h-12 rounded-full shadow-lg flex items-center justify-center transition-all hover:scale-105 ${
          open ? 'bg-gray-600'
          : showBubble ? 'bg-emerald-500 animate-[shake_0.5s_ease-in-out_infinite]'
          : contactBubble ? 'bg-gray-900 animate-[shake_0.5s_ease-in-out_infinite]'
          : 'bg-gray-900'
        }`}
      >
        {open
          ? <X className="w-5 h-5 text-white" />
          : showBubble
            ? <Gift className="w-5 h-5 text-white" />
            : <MessageCircle className="w-5 h-5 text-white" />
        }
      </button>

      <style>{`
        @keyframes shake {
          0%, 100% { transform: rotate(0deg); }
          25% { transform: rotate(-8deg); }
          75% { transform: rotate(8deg); }
        }
      `}</style>
    </>
  );
}
