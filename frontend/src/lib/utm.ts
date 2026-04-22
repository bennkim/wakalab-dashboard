/** UTM 파라미터 캡처 + 7일 localStorage 유지 */

const UTM_KEY = 'wl_utm';
const UTM_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7일

export interface UTMData {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_term?: string;
  utm_content?: string;
  captured_at: number;
}

/** URL에서 UTM 파라미터 캡처 → localStorage 저장 (last-touch) */
export function captureUTM(): void {
  const params = new URLSearchParams(window.location.search);
  const source = params.get('utm_source');
  if (!source) return; // UTM 없으면 스킵

  const data: UTMData = {
    captured_at: Date.now(),
  };
  for (const key of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'] as const) {
    const val = params.get(key);
    if (val) (data as any)[key] = val;
  }

  try {
    localStorage.setItem(UTM_KEY, JSON.stringify(data));
  } catch {}
}

/** 저장된 UTM 읽기 (7일 이내만) */
export function getStoredUTM(): UTMData | null {
  try {
    const raw = localStorage.getItem(UTM_KEY);
    if (!raw) return null;
    const data: UTMData = JSON.parse(raw);
    if (Date.now() - data.captured_at > UTM_TTL_MS) {
      localStorage.removeItem(UTM_KEY);
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

/** UTM → 채널명 변환 */
export function utmToChannel(utm: UTMData | null): string {
  if (!utm?.utm_source) return 'direct';

  const source = utm.utm_source.toLowerCase();
  const medium = (utm.utm_medium || '').toLowerCase();

  // 유료 광고
  if (medium === 'cpc' || medium === 'ppc' || medium === 'paid') {
    if (source.includes('google')) return 'google_ads';
    if (source.includes('facebook') || source.includes('meta') || source.includes('instagram')) return 'meta_ads';
    if (source.includes('naver')) return 'naver_ads';
    if (source.includes('kakao')) return 'kakao_ads';
    if (source.includes('tiktok')) return 'tiktok_ads';
    return `paid_${source}`;
  }

  // 소셜
  if (medium === 'social' || source.includes('facebook') || source.includes('instagram') || source.includes('twitter') || source.includes('linkedin')) {
    return `social_${source}`;
  }

  // 이메일
  if (medium === 'email') return 'email';

  // 레퍼럴
  if (medium === 'referral') return `referral_${source}`;

  return `${source}_${medium || 'unknown'}`;
}

/** 가입 후 UTM 정리 */
export function clearUTM(): void {
  try { localStorage.removeItem(UTM_KEY); } catch {}
}
