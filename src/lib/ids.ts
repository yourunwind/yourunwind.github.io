/** Collision-resistant id generator (falls back gracefully when crypto.randomUUID is unavailable). */
export function uid(prefix = 'id'): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c && typeof c.randomUUID === 'function') return `${prefix}_${c.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  return `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

export type IdFactory = (prefix: string) => string;

/** Deterministic id factory for tests and sample data. */
export function sequentialIds(seed = 'seq'): IdFactory {
  let n = 0;
  return (prefix) => `${prefix}_${seed}${(n++).toString(36).padStart(4, '0')}`;
}

export const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
