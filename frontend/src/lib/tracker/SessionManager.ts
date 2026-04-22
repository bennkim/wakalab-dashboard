import { supabase } from '../supabase';

const SESSION_ID_KEY = 'wl_session_id';
const SESSION_TS_KEY = 'wl_session_ts';
const VISITOR_ID_KEY = 'wl_visitor_id';
const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes

function generateUUID(): string {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function getVisitorId(): string {
  let id = localStorage.getItem(VISITOR_ID_KEY);
  if (!id) {
    id = generateUUID();
    localStorage.setItem(VISITOR_ID_KEY, id);
  }
  return id;
}

function parseUA(): { os: string; browser: string } {
  const ua = navigator.userAgent;
  let os = 'Unknown';
  if (/Mac OS X/.test(ua)) os = 'macOS';
  else if (/Windows/.test(ua)) os = 'Windows';
  else if (/Android/.test(ua)) os = 'Android';
  else if (/iPhone|iPad|iPod/.test(ua)) os = 'iOS';
  else if (/Linux/.test(ua)) os = 'Linux';

  let browser = 'Other';
  if (/Edg\//.test(ua)) browser = 'Edge';
  else if (/Chrome\//.test(ua) && !/Edg\//.test(ua)) browser = 'Chrome';
  else if (/Safari\//.test(ua) && !/Chrome\//.test(ua)) browser = 'Safari';
  else if (/Firefox\//.test(ua)) browser = 'Firefox';

  return { os, browser };
}

function getDeviceType(): string {
  const w = screen.width;
  if (w < 768) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

function getUTMParams(): { utm_source?: string; utm_medium?: string; utm_campaign?: string } {
  const params = new URLSearchParams(window.location.search);
  const result: Record<string, string> = {};
  for (const key of ['utm_source', 'utm_medium', 'utm_campaign']) {
    const val = params.get(key);
    if (val) result[key] = val;
  }
  return result;
}

async function fetchCountry(): Promise<string | null> {
  try {
    const res = await fetch('https://www.cloudflare.com/cdn-cgi/trace');
    const text = await res.text();
    const match = text.match(/loc=([A-Z]{2})/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

class SessionManager {
  private _sessionId: string | null = null;
  private _creating: Promise<string> | null = null;

  async getOrCreateSession(): Promise<string> {
    const existingId = sessionStorage.getItem(SESSION_ID_KEY);
    const lastTs = sessionStorage.getItem(SESSION_TS_KEY);

    if (existingId && lastTs) {
      const elapsed = Date.now() - parseInt(lastTs, 10);
      if (elapsed < SESSION_TIMEOUT_MS) {
        this._sessionId = existingId;
        this.touch();
        return existingId;
      }
    }

    // Deduplicate concurrent creation
    if (this._creating) return this._creating;
    this._creating = this._createSession();
    try {
      return await this._creating;
    } finally {
      this._creating = null;
    }
  }

  private async _createSession(): Promise<string> {
    const visitorId = getVisitorId();
    const { os, browser } = parseUA();
    const utm = getUTMParams();
    const country = await fetchCountry();

    const row = {
      visitor_id: visitorId,
      country,
      device_type: getDeviceType(),
      os,
      browser,
      screen_width: screen.width,
      screen_height: screen.height,
      language: navigator.language,
      referrer: document.referrer || null,
      landing_page: window.location.pathname,
      ...utm,
    };

    const { data, error } = await supabase.from('visitor_sessions').insert(row).select('id').single();
    if (error || !data) {
      // Fallback: use local ID so tracking can still queue events
      const fallbackId = generateUUID();
      sessionStorage.setItem(SESSION_ID_KEY, fallbackId);
      sessionStorage.setItem(SESSION_TS_KEY, String(Date.now()));
      this._sessionId = fallbackId;
      return fallbackId;
    }

    const id = data.id as string;
    sessionStorage.setItem(SESSION_ID_KEY, id);
    sessionStorage.setItem(SESSION_TS_KEY, String(Date.now()));
    this._sessionId = id;
    return id;
  }

  touch(): void {
    sessionStorage.setItem(SESSION_TS_KEY, String(Date.now()));
  }

  getSessionId(): string | null {
    return this._sessionId || sessionStorage.getItem(SESSION_ID_KEY);
  }

  async linkUser(userId: string): Promise<void> {
    const sessionId = this.getSessionId();
    if (!sessionId) return;
    await supabase
      .from('visitor_sessions')
      .update({ user_id: userId })
      .eq('id', sessionId);
  }
}

export const sessionManager = new SessionManager();
