/** Browser persistence (localStorage) with sanitising load and first-run sample data. */
import { sanitizeState } from '../lib/backup';
import { buildSampleState } from '../lib/sampleData';
import { emptyState } from '../lib/defaults';
import type { AppState, Theme } from '../lib/types';

export const STORAGE_KEY = 'fitstreak:v1';

export function preferredTheme(): Theme {
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function loadState(today: string): { state: AppState; firstRun: boolean } {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Storage blocked (rare privacy modes) — the app still works in-memory.
    return { state: buildSampleState(today, preferredTheme()), firstRun: true };
  }
  if (raw === null) return { state: buildSampleState(today, preferredTheme()), firstRun: true };
  try {
    return { state: sanitizeState(JSON.parse(raw), today).state, firstRun: false };
  } catch {
    try {
      localStorage.setItem(`${STORAGE_KEY}:corrupt`, raw);
    } catch {
      /* ignore */
    }
    return { state: emptyState(preferredTheme()), firstRun: false };
  }
}

export function saveState(state: AppState): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
