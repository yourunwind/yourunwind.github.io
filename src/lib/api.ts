/** Thin client for the optional Express API. Every call degrades gracefully when no server exists. */
import type { CoachInput, CoachReply, CoachTag } from './coach';

/** Static hosts (GitHub Pages) build with VITE_STATIC=1: there is no server, so never call it. */
export const API_AVAILABLE = import.meta.env.VITE_STATIC !== '1';

async function request<T>(path: string, init: RequestInit = {}, timeoutMs = 20_000): Promise<T> {
  if (!API_AVAILABLE) throw new Error('No API server available');
  const ctrl = new AbortController();
  const id = window.setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(path, {
      ...init,
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
    });
    const type = res.headers.get('content-type') ?? '';
    if (!type.includes('application/json')) throw new Error('No API server available');
    const body = (await res.json()) as T & { error?: string };
    if (!res.ok) throw new Error(body.error ?? `Request failed (${res.status})`);
    return body;
  } finally {
    window.clearTimeout(id);
  }
}

export interface HealthInfo {
  ok: boolean;
  ai: boolean;
  model: string | null;
}

export function fetchHealth(): Promise<HealthInfo> {
  return request<HealthInfo>('/api/health', { method: 'GET' }, 5000);
}

const TAGS: CoachTag[] = ['move', 'recover', 'fuel', 'focus', 'hydrate', 'celebrate'];

function isReply(v: unknown): v is CoachReply {
  if (!v || typeof v !== 'object') return false;
  const r = v as CoachReply;
  return (
    typeof r.headline === 'string' &&
    Array.isArray(r.tips) &&
    r.tips.every((t) => typeof t.title === 'string' && typeof t.detail === 'string' && TAGS.includes(t.tag))
  );
}

export type CoachFallbackReason = 'not-configured' | 'unavailable' | 'refused';

export async function fetchCoach(input: CoachInput): Promise<CoachReply & { reason?: CoachFallbackReason }> {
  const reply = await request<unknown>('/api/coach', { method: 'POST', body: JSON.stringify(input) }, 45_000);
  if (!isReply(reply)) throw new Error('Unexpected coach response');
  const reason = (reply as { reason?: unknown }).reason;
  return {
    headline: reply.headline,
    tips: reply.tips.slice(0, 4),
    source: reply.source === 'ai' ? 'ai' : 'offline',
    reason: reason === 'not-configured' || reason === 'unavailable' || reason === 'refused' ? reason : undefined,
  };
}

export interface SyncPushResult {
  code: string;
  expiresAt: string;
}

export function pushSync(payload: string): Promise<SyncPushResult> {
  return request<SyncPushResult>('/api/sync', { method: 'POST', body: JSON.stringify({ payload }) });
}

export function pullSync(code: string): Promise<{ payload: string }> {
  return request<{ payload: string }>(`/api/sync/${encodeURIComponent(code)}`, { method: 'GET' });
}
