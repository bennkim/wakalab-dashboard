/**
 * API module — re-exports all domain APIs for backward compatibility.
 * Usage: import { createJob, compareVideos, ... } from '@/lib/api'
 */

import { supabase } from '../supabase';

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

/** Simple API helper (no auth required) */
export const api = {
  async post(path: string, body: Record<string, unknown>) {
    const res = await fetch(`${API_URL}/api${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const detail = await res.json().catch(() => ({ detail: 'Unknown error' }));
      throw new Error(typeof detail.detail === 'string' ? detail.detail : JSON.stringify(detail.detail));
    }
    return res.json();
  },
};

export async function authHeaders(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (token) return { Authorization: `Bearer ${token}` };
  return {};
}

// Re-export all domain APIs
export * from './analyze';
export * from './compare';
export * from './radar';
export * from './library';
export * from './admin';
export * from './auth';
