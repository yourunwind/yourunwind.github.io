import type { Activity, Energy } from '../types';

export const TODAY = '2026-12-14';

let n = 0;
export function act(date: string, activity: string, minutes: number, energy: Energy = 3, extra: Partial<Activity> = {}): Activity {
  n++;
  return { id: `t_${n}`, date, activity, minutes, energy, notes: '', createdAt: 1_700_000_000_000 + n, source: 'manual', ...extra };
}
