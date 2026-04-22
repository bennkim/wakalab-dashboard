/**
 * 이벤트 트리거 — 중앙 발송 함수.
 *
 * 사용법:
 *   import { trigger } from '@/lib/tracker/trigger';
 *   trigger('Report_Tab_Btn_Click', { tab_name: 'formula' });
 *
 * - events.ts에 정의된 이벤트만 발송 (미등록 이벤트는 콘솔 경고)
 * - 어드민이면 무시
 * - 공통 프로퍼티 자동 첨부 (page, timestamp)
 */

import { tracker } from './EventTracker';
import { EVENT_KEYS } from './events';

const registeredKeys = new Set(EVENT_KEYS);

export function trigger(eventKey: string, properties: Record<string, unknown> = {}): void {
  // 미등록 이벤트 경고 (dev only)
  if (!registeredKeys.has(eventKey)) {
    if (import.meta.env.DEV) {
      console.warn(`[trigger] Unregistered event: "${eventKey}". Add it to events.ts`);
    }
  }

  // 공통 프로퍼티 자동 첨부
  const enriched: Record<string, unknown> = {
    ...properties,
    _page: window.location.pathname,
    _ts: Date.now(),
  };

  tracker.track(eventKey, enriched);
}
