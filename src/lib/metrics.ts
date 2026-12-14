/**
 * Pure activity metrics: rolling-week totals, streaks, breakdowns,
 * week-over-week comparison and calorie estimates.
 * "This week" is ALWAYS the rolling last 7 days (today + 6 preceding days).
 */
import { addDays, diffDays, isInRollingWeek, lastNDays } from './dates';
import type { Activity } from './types';

/** Newest first: date desc, then createdAt desc. */
export function sortActivities(list: readonly Activity[]): Activity[] {
  return [...list].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return b.createdAt - a.createdAt;
  });
}

export function minutesByDate(list: readonly Activity[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const a of list) map.set(a.date, (map.get(a.date) ?? 0) + a.minutes);
  return map;
}

export function activitiesInWeek(list: readonly Activity[], today: string): Activity[] {
  return list.filter((a) => isInRollingWeek(a.date, today));
}

export function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export interface TypeBreakdown {
  type: string;
  minutes: number;
  sessions: number;
  avgEnergy: number;
  pct: number;
}

export function breakdownByType(list: readonly Activity[]): TypeBreakdown[] {
  const total = list.reduce((s, a) => s + a.minutes, 0);
  const groups = new Map<string, { minutes: number; sessions: number; energy: number }>();
  for (const a of list) {
    const g = groups.get(a.activity) ?? { minutes: 0, sessions: 0, energy: 0 };
    g.minutes += a.minutes;
    g.sessions += 1;
    g.energy += a.energy;
    groups.set(a.activity, g);
  }
  return [...groups.entries()]
    .map(([type, g]) => ({
      type,
      minutes: g.minutes,
      sessions: g.sessions,
      avgEnergy: round1(g.energy / g.sessions),
      pct: total > 0 ? Math.round((g.minutes / total) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.minutes - a.minutes || a.type.localeCompare(b.type));
}

export interface DayMinutes {
  date: string;
  minutes: number;
  sessions: number;
}

export function dailySeries(list: readonly Activity[], end: string, days = 7): DayMinutes[] {
  const dates = lastNDays(end, days);
  const byDate = new Map<string, DayMinutes>(dates.map((d) => [d, { date: d, minutes: 0, sessions: 0 }]));
  for (const a of list) {
    const row = byDate.get(a.date);
    if (row) {
      row.minutes += a.minutes;
      row.sessions += 1;
    }
  }
  return dates.map((d) => byDate.get(d)!);
}

/** Days since the most recent entry on or before today; null when there are none. */
export function daysSinceLastActivity(list: readonly Activity[], today: string): number | null {
  let latest: string | null = null;
  for (const a of list) {
    if (a.date <= today && (latest === null || a.date > latest)) latest = a.date;
  }
  return latest === null ? null : diffDays(latest, today);
}

export function lastActivityDate(list: readonly Activity[], today: string): string | null {
  let latest: string | null = null;
  for (const a of list) if (a.date <= today && (latest === null || a.date > latest)) latest = a.date;
  return latest;
}

/**
 * Current streak of consecutive active days. The streak stays "alive" through
 * today: if today has no entry yet, we count back from yesterday.
 */
export function currentStreak(list: readonly Activity[], today: string): number {
  const active = new Set(list.map((a) => a.date));
  let cursor = active.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (active.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

export function longestStreak(list: readonly Activity[]): number {
  const dates = [...new Set(list.map((a) => a.date))].sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of dates) {
    run = prev !== null && diffDays(prev, d) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export interface WeeklySummary {
  total: number;
  goal: number;
  remaining: number;
  progressPct: number;
  /** progress clamped to 100 for bars */
  progressBarPct: number;
  activeDays: number;
  sessions: number;
  avgEnergy: number | null;
  streak: number;
  dailyPace: number;
  byType: TypeBreakdown[];
  daily: DayMinutes[];
  goalMet: boolean;
}

export function weeklySummary(list: readonly Activity[], today: string, goal: number): WeeklySummary {
  const week = activitiesInWeek(list, today);
  const total = week.reduce((s, a) => s + a.minutes, 0);
  const activeDays = new Set(week.map((a) => a.date)).size;
  const avgEnergy = week.length ? round1(week.reduce((s, a) => s + a.energy, 0) / week.length) : null;
  const progressPct = goal > 0 ? Math.round((total / goal) * 100) : 0;
  return {
    total,
    goal,
    remaining: Math.max(0, goal - total),
    progressPct,
    progressBarPct: Math.min(100, goal > 0 ? (total / goal) * 100 : 0),
    activeDays,
    sessions: week.length,
    avgEnergy,
    streak: currentStreak(list, today),
    dailyPace: Math.round(goal / 7),
    byType: breakdownByType(week),
    daily: dailySeries(list, today, 7),
    goalMet: total >= goal,
  };
}

export interface WeekBucket {
  label: string;
  start: string;
  end: string;
  minutes: number;
  activeDays: number;
  sessions: number;
  /** minutes delta vs the previous (older) bucket */
  delta: number | null;
  /** % change vs previous bucket; null when previous is 0 */
  deltaPct: number | null;
}

/** Four rolling 7-day windows, oldest first. Index 3 = "This week". */
export function fourWeekComparison(list: readonly Activity[], today: string): WeekBucket[] {
  const buckets: WeekBucket[] = [];
  for (let w = 3; w >= 0; w--) {
    const end = addDays(today, -7 * w);
    const start = addDays(end, -6);
    const inWindow = list.filter((a) => a.date >= start && a.date <= end);
    buckets.push({
      label: w === 0 ? 'This week' : w === 1 ? 'Last week' : `${w} weeks ago`,
      start,
      end,
      minutes: inWindow.reduce((s, a) => s + a.minutes, 0),
      activeDays: new Set(inWindow.map((a) => a.date)).size,
      sessions: inWindow.length,
      delta: null,
      deltaPct: null,
    });
  }
  for (let i = 1; i < buckets.length; i++) {
    const prev = buckets[i - 1].minutes;
    buckets[i].delta = buckets[i].minutes - prev;
    buckets[i].deltaPct = prev > 0 ? Math.round(((buckets[i].minutes - prev) / prev) * 100) : null;
  }
  return buckets;
}

/** MET values used for rough calorie estimates. */
export const MET: Record<string, number> = {
  Walking: 3.5,
  Running: 9.8,
  Cycling: 7.5,
  Sports: 7.0,
  Yoga: 2.5,
  Strength: 5.0,
  Stretching: 2.3,
  Dance: 5.5,
  Swimming: 7.0,
};

export function metFor(activity: string): number {
  return MET[activity] ?? 4.0;
}

/** kcal ≈ MET × 3.5 × kg ÷ 200 × minutes */
export function estimateCalories(activity: string, minutes: number, weightKg: number): number {
  return Math.round(((metFor(activity) * 3.5 * weightKg) / 200) * minutes);
}

export function caloriesForDate(list: readonly Activity[], date: string, weightKg: number): number {
  return list.filter((a) => a.date === date).reduce((s, a) => s + estimateCalories(a.activity, a.minutes, weightKg), 0);
}

export interface LifetimeStats {
  totalMinutes: number;
  totalHours: number;
  sessions: number;
  activeDays: number;
  distinctTypes: number;
  longestStreak: number;
  highEnergySessions: number;
}

export function lifetimeStats(list: readonly Activity[]): LifetimeStats {
  const totalMinutes = list.reduce((s, a) => s + a.minutes, 0);
  return {
    totalMinutes,
    totalHours: round1(totalMinutes / 60),
    sessions: list.length,
    activeDays: new Set(list.map((a) => a.date)).size,
    distinctTypes: new Set(list.map((a) => a.activity)).size,
    longestStreak: longestStreak(list),
    highEnergySessions: list.filter((a) => a.energy >= 4).length,
  };
}

export function uniqueActivityTypes(list: readonly Activity[]): string[] {
  return [...new Set(list.map((a) => a.activity))].sort((a, b) => a.localeCompare(b));
}

export interface HistoryFilter {
  query: string;
  type: string; // 'all' or activity name
  start: string | null;
  end: string | null;
}

export function isRangeInverted(start: string | null, end: string | null): boolean {
  return Boolean(start && end && start > end);
}

export function filterActivities(list: readonly Activity[], f: HistoryFilter): Activity[] {
  const q = f.query.trim().toLowerCase();
  const { start, end } = f;
  // An inverted range matches nothing; the UI warns and offers "Swap dates".
  if (isRangeInverted(start, end)) return [];
  return sortActivities(
    list.filter((a) => {
      if (f.type !== 'all' && a.activity !== f.type) return false;
      if (start && a.date < start) return false;
      if (end && a.date > end) return false;
      if (q && !a.activity.toLowerCase().includes(q) && !a.notes.toLowerCase().includes(q)) return false;
      return true;
    }),
  );
}
