import { supabase } from '../supabase';
import { sessionManager } from './SessionManager';
import { isAdminUser } from './events';

interface QueuedEvent {
  event_type: string;
  page: string;
  element?: string | null;
  metadata: Record<string, unknown>;
  scroll_depth?: number | null;
  time_on_page_sec?: number | null;
  created_at: string;
}

const MAX_QUEUE = 100;
const FLUSH_INTERVAL_MS = 5_000;
const FLUSH_THRESHOLD = 10;

class EventTracker {
  private queue: QueuedEvent[] = [];
  private flushing = false;
  private intervalId: ReturnType<typeof setInterval> | null = null;

  private disabled = false;
  private adminBlocked = false;

  constructor() {
    if (!import.meta.env.VITE_SUPABASE_URL) {
      this.disabled = true;
      return;
    }
    this.startFlushInterval();
    this.setupBeforeUnload();
  }

  /** 어드민 유저 감지 시 트래킹 차단 */
  setUser(userId: string | undefined): void {
    this.adminBlocked = isAdminUser(userId);
  }

  track(eventType: string, metadata: Record<string, unknown> = {}): void {
    if (this.disabled || this.adminBlocked) return;
    const event: QueuedEvent = {
      event_type: eventType,
      page: window.location.pathname,
      element: (metadata.element as string) || null,
      metadata,
      scroll_depth: (metadata.scroll_depth as number) ?? (metadata.depth as number) ?? null,
      time_on_page_sec: (metadata.time_on_page_sec as number) ?? null,
      created_at: new Date().toISOString(),
    };

    this.queue.push(event);

    // Drop oldest if over limit
    if (this.queue.length > MAX_QUEUE) {
      this.queue = this.queue.slice(-MAX_QUEUE);
    }

    if (this.queue.length >= FLUSH_THRESHOLD) {
      this.flush();
    }
  }

  private startFlushInterval(): void {
    if (this.intervalId) return;
    this.intervalId = setInterval(() => this.flush(), FLUSH_INTERVAL_MS);
  }

  private setupBeforeUnload(): void {
    window.addEventListener('beforeunload', () => {
      this.flushSync();
    });

    // Also handle visibilitychange for mobile
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') {
        this.flushSync();
      }
    });
  }

  async flush(): Promise<void> {
    if (this.flushing || this.queue.length === 0) return;
    this.flushing = true;

    const batch = [...this.queue];
    this.queue = [];

    try {
      const sessionId = await sessionManager.getOrCreateSession();

      const rows = batch.map((e) => ({
        session_id: sessionId,
        event_type: e.event_type,
        page: e.page,
        element: e.element,
        metadata: e.metadata,
        scroll_depth: e.scroll_depth,
        time_on_page_sec: e.time_on_page_sec,
        created_at: e.created_at,
      }));

      const { error } = await supabase.from('visitor_events').insert(rows);
      if (error && error.code !== '23505') {
        // Put events back for retry (skip duplicate conflicts)
        this.queue = [...batch, ...this.queue].slice(-MAX_QUEUE);
      } else {
        // Update session stats
        const analyzedEvent = batch.find((e) => e.event_type === 'analyze_start');
        const comparedEvent = batch.find((e) => e.event_type === 'compare_start');
        const updates: Record<string, unknown> = {
          ended_at: new Date().toISOString(),
        };
        if (analyzedEvent) updates.analyzed = true;
        if (comparedEvent) updates.compared = true;

        await supabase
          .from('visitor_sessions')
          .update(updates)
          .eq('id', sessionId);
      }
    } catch {
      // Put events back for retry
      this.queue = [...batch, ...this.queue].slice(-MAX_QUEUE);
    } finally {
      this.flushing = false;
    }
  }

  private flushSync(): void {
    if (this.queue.length === 0) return;

    const sessionId = sessionManager.getSessionId();
    if (!sessionId) return;

    const rows = this.queue.map((e) => ({
      session_id: sessionId,
      event_type: e.event_type,
      page: e.page,
      element: e.element,
      metadata: e.metadata,
      scroll_depth: e.scroll_depth,
      time_on_page_sec: e.time_on_page_sec,
      created_at: e.created_at,
    }));

    const payload = JSON.stringify(rows);
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
    const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
    const url = `${supabaseUrl}/rest/v1/visitor_events`;

    // sendBeacon은 커스텀 헤더를 보낼 수 없어 Supabase CORS 에러 발생
    // keepalive fetch로 통일하여 인증 헤더 포함
    try {
      fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Prefer: 'return=minimal',
        },
        body: payload,
        keepalive: true,
      });
    } catch {
      // Best-effort — nothing more we can do
    }

    this.queue = [];
  }
}

export const tracker = new EventTracker();
