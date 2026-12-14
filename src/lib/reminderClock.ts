/**
 * When each reminder fires next. The reminder engine writes it; the header
 * countdown reads it through useSyncExternalStore.
 */
export type ReminderKey = 'hydration' | 'movement' | 'posture' | 'sleep';

export const REMINDER_LABELS: Record<ReminderKey, string> = {
  hydration: 'Drink water',
  movement: 'Move break',
  posture: 'Posture check',
  sleep: 'Wind down',
};

export type ReminderDue = Partial<Record<ReminderKey, number>>;

let due: ReminderDue = {};
const listeners = new Set<() => void>();

export function setReminderDue(next: ReminderDue): void {
  due = next;
  listeners.forEach((l) => l());
}

export function getReminderDue(): ReminderDue {
  return due;
}

export function subscribeReminderDue(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The reminder that fires soonest, if any. */
export function nextReminder(d: ReminderDue): { key: ReminderKey; at: number } | null {
  let best: { key: ReminderKey; at: number } | null = null;
  for (const [key, at] of Object.entries(d) as [ReminderKey, number][]) {
    if (best === null || at < best.at) best = { key, at };
  }
  return best;
}

/**
 * Epoch ms of the next wind-down reminder: 30 min before `sleepAt` (HH:MM),
 * today if still ahead (and not already shown today), otherwise tomorrow.
 */
export function nextSleepReminder(sleepAt: string, now: Date, firedToday: boolean): number {
  const [h, m] = sleepAt.split(':').map(Number);
  const at = new Date(now);
  at.setHours(h, m - 30, 0, 0); // Date wraps negative minutes to the previous hour/day
  if (at.getTime() <= now.getTime() || firedToday) at.setDate(at.getDate() + 1);
  return at.getTime();
}
