import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import type { User, Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { api, getUserProfile } from '../lib/api';
import { getStoredUTM, utmToChannel, clearUTM } from '../lib/utm';
import { tracker } from '../lib/tracker/EventTracker';
import OnboardingModal from '../components/OnboardingModal';
import ServiceIntroModal from '../components/ServiceIntroModal';

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  onboardingCompleted: boolean | null;
  extraInfoCompleted: boolean | null;
  refreshProfile: () => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signInWithKakao: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  loading: true,
  onboardingCompleted: null,
  extraInfoCompleted: null,
  refreshProfile: async () => {},
  signInWithGoogle: async () => {},
  signInWithKakao: async () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [onboardingCompleted, setOnboardingCompleted] = useState<boolean | null>(null);
  const [extraInfoCompleted, setExtraInfoCompleted] = useState<boolean | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const notifiedRef = useRef(false);

  const fetchProfile = useCallback(async () => {
    try {
      const profile = await getUserProfile();
      setOnboardingCompleted(profile.onboarding_completed ?? false);
      setExtraInfoCompleted(profile.extra_info_completed ?? false);
      if (!profile.onboarding_completed) {
        setShowOnboarding(true);
      }
    } catch {
      setOnboardingCompleted(false);
      setExtraInfoCompleted(false);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);
      if (session?.user) fetchProfile();
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      // 신규 가입 감지 (생성 후 60초 이내)
      if (event === 'SIGNED_IN' && session?.user) {
        const createdAt = new Date(session.user.created_at).getTime();
        const now = Date.now();
        const isNewUser = now - createdAt < 60000;

        if (isNewUser) {
          // Meta Pixel
          if (typeof window.fbq === 'function') {
            window.fbq('track', 'CompleteRegistration', {
              content_name: 'WakaLab Signup',
              status: true,
            });
          }
          // UTM → 유입 채널 저장
          const utm = getStoredUTM();
          const channel = utmToChannel(utm);
          supabase.from('user_profiles').update({
            acquisition_channel: channel,
            utm_source: utm?.utm_source || null,
            utm_medium: utm?.utm_medium || null,
            utm_campaign: utm?.utm_campaign || null,
          }).eq('id', session.user.id).then(() => clearUTM(), () => {});
        }
      }
      setSession(session);
      setUser(session?.user ?? null);
      setLoading(false);

      // 어드민이면 트래킹 차단
      tracker.setUser(session?.user?.id);

      // Notify on first sign-in (new user)
      if (event === 'SIGNED_IN' && session?.user && !notifiedRef.current) {
        notifiedRef.current = true;
        const created = new Date(session.user.created_at);
        const isNew = Date.now() - created.getTime() < 60_000;
        if (isNew) {
          api.post('/notify-signup', {
            email: session.user.email || '',
            name: session.user.user_metadata?.full_name || session.user.user_metadata?.name || '',
            provider: session.user.app_metadata?.provider || 'unknown',
          }).catch((e) => console.warn('[Auth] session refresh failed:', e));
        }
        fetchProfile();
      }

      if (event === 'SIGNED_OUT') {
        setOnboardingCompleted(null);
        setExtraInfoCompleted(null);
        setShowOnboarding(false);
      }
    });

    return () => subscription.unsubscribe();
  }, [fetchProfile]);

  const refreshProfile = useCallback(async () => {
    await fetchProfile();
  }, [fetchProfile]);

  const signInWithGoogle = async () => {
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: `${window.location.origin}/app` },
    });
  };

  const signInWithKakao = async () => {
    await supabase.auth.signInWithOAuth({
      provider: 'kakao',
      options: { redirectTo: `${window.location.origin}/app` },
    });
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    window.location.href = '/';
  };

  const [showServiceIntro, setShowServiceIntro] = useState(false);

  // 첫 방문 시 서비스 소개 모달 표시
  useEffect(() => {
    if (user && !loading && window.location.pathname.startsWith('/app')) {
      const seen = localStorage.getItem('wakalab_intro_seen');
      if (!seen) {
        setShowServiceIntro(true);
      }
    }
  }, [user, loading]);

  const handleServiceIntroClose = () => {
    localStorage.setItem('wakalab_intro_seen', '1');
    setShowServiceIntro(false);
  };

  const handleOnboardingClose = () => {
    setShowOnboarding(false);
    setOnboardingCompleted(true);
  };

  return (
    <AuthContext.Provider value={{
      user, session, loading, onboardingCompleted, extraInfoCompleted,
      refreshProfile, signInWithGoogle, signInWithKakao, signOut,
    }}>
      {children}
      {showServiceIntro && user && <ServiceIntroModal onClose={handleServiceIntroClose} />}
      {!showServiceIntro && showOnboarding && user && window.location.pathname.startsWith('/app') && <OnboardingModal onClose={handleOnboardingClose} />}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
