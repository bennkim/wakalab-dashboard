import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { trigger } from '../lib/tracker/trigger';
import { sessionManager } from '../lib/tracker/SessionManager';

export function usePageTracker(): void {
  const { pathname } = useLocation();
  const prevPath = useRef<string | null>(null);
  const enteredAt = useRef<number>(Date.now());
  const scrollMilestones = useRef<Set<number>>(new Set());

  useEffect(() => {
    if (prevPath.current && prevPath.current !== pathname) {
      const timeOnPage = Math.round((Date.now() - enteredAt.current) / 1000);
      trigger('System_Page_Leave', { page: prevPath.current, time_on_page_sec: timeOnPage });
    }

    trigger('System_Page_View', { page: pathname });
    prevPath.current = pathname;
    enteredAt.current = Date.now();
    scrollMilestones.current = new Set();
    sessionManager.touch();

    const milestones = [25, 50, 75, 100];
    function onScroll() {
      const scrollTop = window.scrollY || document.documentElement.scrollTop;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) return;
      const pct = Math.round((scrollTop / docHeight) * 100);
      for (const m of milestones) {
        if (pct >= m && !scrollMilestones.current.has(m)) {
          scrollMilestones.current.add(m);
          trigger('System_Scroll', { page: pathname, depth: m });
        }
      }
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => { window.removeEventListener('scroll', onScroll); };
  }, [pathname]);

  useEffect(() => {
    return () => {
      if (prevPath.current) {
        const timeOnPage = Math.round((Date.now() - enteredAt.current) / 1000);
        trigger('System_Page_Leave', { page: prevPath.current, time_on_page_sec: timeOnPage });
      }
    };
  }, []);
}
