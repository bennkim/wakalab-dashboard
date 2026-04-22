import { useState, useEffect, useCallback } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { UPDATES } from '../../data/updates';
import { useTranslation } from 'react-i18next';
import {
  Radar, LogOut, ChevronDown, Megaphone,
} from 'lucide-react';
import { WakaLabLogo } from '../ui/WakaLabLogo';
import FloatingContact from '../FloatingContact';
import { useAuth } from '../../contexts/AuthContext';
import { SUPPORTED_LANGS, LANG_META, type Lang } from '../../i18n';
import { updatePreferredLanguage } from '../../lib/api';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from '../ui/dropdown-menu';

const LAST_SEEN_KEY = 'wakalab_last_seen_update';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const { t, i18n } = useTranslation();
  const { user, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const lang = i18n.language as Lang;

  function switchLang(next: Lang) {
    i18n.changeLanguage(next);
    if (user) updatePreferredLanguage(next).catch(() => {});
    const currentPrefix = lang === 'ko' ? '' : `/${lang}`;
    let path = location.pathname;
    if (currentPrefix && path.startsWith(currentPrefix)) {
      path = path.slice(currentPrefix.length) || '/';
    }
    const newPrefix = next === 'ko' ? '' : `/${next}`;
    const newPath = newPrefix + (path === '/' ? '' : path);
    navigate(newPath || '/');
  }

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const isHome = location.pathname === '/app' || location.pathname === '/app/analyze';

  // 업데이트 레드닷
  const latestVersion = UPDATES[0]?.version || '';
  const [hasNewUpdate, setHasNewUpdate] = useState(() => {
    try { return localStorage.getItem(LAST_SEEN_KEY) !== latestVersion; }
    catch { return false; }
  });
  const dismissUpdate = useCallback(() => {
    setHasNewUpdate(false);
    try { localStorage.setItem(LAST_SEEN_KEY, latestVersion); } catch {}
  }, [latestVersion]);

  // 홈에서 스크롤 시 로고가 탑바 우측에 자연스럽게 등장
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    if (!isHome) { setScrolled(false); return; }
    const onScroll = () => setScrolled(window.scrollY > 80);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [isHome]);

  return (
    <div className="min-h-screen bg-[#fafafa] flex flex-col">
      {/* Top bar */}
      <header className={`h-14 flex items-center justify-between px-4 sm:px-6 sticky top-0 z-30 transition-all duration-300 ${
        isHome && !scrolled
          ? 'bg-transparent border-b border-transparent'
          : isHome && scrolled
            ? 'bg-white border-b border-transparent'
            : 'bg-white border-b border-gray-200/60'
      }`}>
        {/* Left */}
        <div className="w-28">
          {!isHome ? (
            <Link to="/app">
              <WakaLabLogo className="w-28 h-10" />
            </Link>
          ) : (
            <Link
              to="/app"
              className={`inline-block transition-all duration-400 ease-out will-change-[opacity,transform] ${
                scrolled ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-2 pointer-events-none'
              }`}
              style={{ transitionProperty: 'opacity, transform' }}
            >
              <WakaLabLogo className="w-28 h-10" />
            </Link>
          )}
        </div>

        {/* Center: spacer */}
        <div />

        {/* Right: Profile + Radar + Lang + Logout */}
        <div className="flex items-center gap-1">
          <Link
            to="/app/radar"
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm transition-colors ${
              location.pathname.startsWith('/app/radar')
                ? 'bg-gray-900 text-white'
                : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
            }`}
          >
            <Radar className="w-4 h-4" strokeWidth={1.5} />
          </Link>

          <Link
            to="/app/updates"
            onClick={dismissUpdate}
            className={`relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm transition-colors ${
              location.pathname === '/app/updates'
                ? 'bg-gray-900 text-white'
                : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
            }`}
          >
            <Megaphone className="w-4 h-4" strokeWidth={1.5} />
            {hasNewUpdate && (
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-red-500 ring-2 ring-white" />
            )}
          </Link>

          {/* Language — shadcn DropdownMenu */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-sm text-gray-500 hover:bg-gray-50 hover:text-gray-900 transition-colors focus:outline-none">
                <span className="text-base">{LANG_META[lang].flag}</span>
                <ChevronDown className="w-3 h-3" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-[140px]">
              {SUPPORTED_LANGS.map((l) => (
                <DropdownMenuItem
                  key={l}
                  onSelect={() => switchLang(l)}
                  className={`gap-2 ${l === lang ? 'text-gray-900 font-medium' : 'text-gray-500'}`}
                >
                  <span>{LANG_META[l].flag}</span>
                  <span>{LANG_META[l].label}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Profile avatar */}
          {user && (
            <div className="w-8 h-8 rounded-full overflow-hidden bg-gray-200 flex items-center justify-center ml-1" title={user.email || ''}>
              {user.user_metadata?.avatar_url ? (
                <img src={user.user_metadata.avatar_url} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="text-xs font-semibold text-gray-500">
                  {(user.email || '?')[0].toUpperCase()}
                </span>
              )}
            </div>
          )}

          {/* Logout */}
          <button
            onClick={handleSignOut}
            className="flex items-center px-2 py-1.5 rounded-lg text-gray-400 hover:bg-gray-50 hover:text-gray-600 transition-colors"
            title={t('menu.logout')}
          >
            <LogOut className="w-4 h-4" strokeWidth={1.5} />
          </button>
        </div>
      </header>

      {/* Main area */}
      <main className="flex-1 p-4 sm:p-6 lg:p-8">
        {children}
      </main>

      <FloatingContact />
    </div>
  );
}
