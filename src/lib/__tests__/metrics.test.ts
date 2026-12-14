import { describe, expect, it } from 'vitest';
import {
  breakdownByType,
  currentStreak,
  dailySeries,
  daysSinceLastActivity,
  estimateCalories,
  filterActivities,
  fourWeekComparison,
  isRangeInverted,
  lifetimeStats,
  longestStreak,
  sortActivities,
  weeklySummary,
} from '../metrics';
import { addDays, diffDays, isInRollingWeek, isValidISODate, lastNDays, parseISODate, relativeLabel } from '../dates';
import { act, TODAY } from './helpers';

const d = (n: number) => addDays(TODAY, -n);

describe('dates', () => {
  it('parses strictly and does calendar maths in UTC', () => {
    expect(parseISODate('2026-02-30')).toBeNull();
    expect(isValidISODate('2028-02-29')).toBe(true);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(diffDays('2026-12-01', TODAY)).toBe(13);
    expect(lastNDays(TODAY, 7)).toEqual([d(6), d(5), d(4), d(3), d(2), d(1), TODAY]);
  });
  it('"this week" = today and the 6 days before', () => {
    expect(isInRollingWeek(TODAY, TODAY)).toBe(true);
    expect(isInRollingWeek(d(6), TODAY)).toBe(true);
    expect(isInRollingWeek(d(7), TODAY)).toBe(false);
    expect(isInRollingWeek(addDays(TODAY, 1), TODAY)).toBe(false);
  });
  it('relative labels', () => {
    expect(relativeLabel(TODAY, TODAY)).toBe('Today');
    expect(relativeLabel(d(1), TODAY)).toBe('Yesterday');
  });
});

describe('sorting & history filters', () => {
  const list = [act(d(2), 'Yoga', 20, 3, { notes: 'Morning flow', createdAt: 5 }), act(TODAY, 'Running', 30, 4, { createdAt: 1 }), act(TODAY, 'Cycling', 25, 5, { createdAt: 9, notes: 'Lake loop' })];

  it('newest first: date desc then createdAt desc', () => {
    expect(sortActivities(list).map((a) => a.activity)).toEqual(['Cycling', 'Running', 'Yoga']);
  });
  it('keyword search covers activity name and notes, case-insensitive', () => {
    expect(filterActivities(list, { query: 'LAKE', type: 'all', start: null, end: null }).map((a) => a.activity)).toEqual(['Cycling']);
    expect(filterActivities(list, { query: 'yog', type: 'all', start: null, end: null })).toHaveLength(1);
  });
  it('category and date range filters', () => {
    expect(filterActivities(list, { query: '', type: 'Running', start: null, end: null })).toHaveLength(1);
    expect(filterActivities(list, { query: '', type: 'all', start: d(2), end: d(2) })).toHaveLength(1);
    expect(filterActivities(list, { query: '', type: 'all', start: d(1), end: null })).toHaveLength(2);
  });
  it('inverted ranges are detected and match nothing', () => {
    expect(isRangeInverted(TODAY, d(3))).toBe(true);
    expect(isRangeInverted(d(3), TODAY)).toBe(false);
    expect(filterActivities(list, { query: '', type: 'all', start: TODAY, end: d(3) })).toEqual([]);
  });
});

describe('weekly summary', () => {
  const list = [
    act(TODAY, 'Running', 30, 4),
    act(TODAY, 'Yoga', 20, 2),
    act(d(1), 'Running', 40, 5),
    act(d(3), 'Cycling', 60, 3),
    act(d(7), 'Swimming', 100, 5), // outside the rolling week
  ];
  const s = weeklySummary(list, TODAY, 300);

  it('totals only the rolling 7 days', () => {
    expect(s.total).toBe(150);
    expect(s.remaining).toBe(150);
    expect(s.progressPct).toBe(50);
    expect(s.activeDays).toBe(3);
    expect(s.sessions).toBe(4);
    expect(s.avgEnergy).toBe(3.5);
    expect(s.dailyPace).toBe(43);
    expect(s.goalMet).toBe(false);
  });
  it('breakdown by type with minutes, sessions, avg energy and %', () => {
    expect(s.byType[0]).toEqual({ type: 'Running', minutes: 70, sessions: 2, avgEnergy: 4.5, pct: 46.7 });
    expect(s.byType.map((b) => b.type)).toEqual(['Running', 'Cycling', 'Yoga']);
    expect(breakdownByType([])).toEqual([]);
  });
  it('daily series covers 7 days oldest → today', () => {
    const series = dailySeries(list, TODAY);
    expect(series).toHaveLength(7);
    expect(series[6]).toEqual({ date: TODAY, minutes: 50, sessions: 2 });
    expect(series[3]).toEqual({ date: d(3), minutes: 60, sessions: 1 });
  });
  it('caps the bar but not the percentage when the goal is exceeded', () => {
    const big = weeklySummary([act(TODAY, 'Running', 400)], TODAY, 300);
    expect(big.progressPct).toBe(133);
    expect(big.progressBarPct).toBe(100);
    expect(big.remaining).toBe(0);
    expect(big.goalMet).toBe(true);
  });
});

describe('streaks & gaps', () => {
  it('current streak stays alive through today', () => {
    expect(currentStreak([act(d(1), 'Yoga', 10), act(d(2), 'Yoga', 10)], TODAY)).toBe(2);
    expect(currentStreak([act(TODAY, 'Yoga', 10), act(d(1), 'Yoga', 10), act(d(3), 'Yoga', 10)], TODAY)).toBe(2);
    expect(currentStreak([act(d(2), 'Yoga', 10)], TODAY)).toBe(0);
    expect(currentStreak([], TODAY)).toBe(0);
  });
  it('longest streak across history', () => {
    expect(longestStreak([act(d(10), 'Yoga', 5), act(d(9), 'Yoga', 5), act(d(8), 'Yoga', 5), act(d(2), 'Yoga', 5)])).toBe(3);
  });
  it('days since last activity ignores future-dated rows', () => {
    expect(daysSinceLastActivity([], TODAY)).toBeNull();
    expect(daysSinceLastActivity([act(d(4), 'Yoga', 5)], TODAY)).toBe(4);
    expect(daysSinceLastActivity([act(addDays(TODAY, 2), 'Yoga', 5)], TODAY)).toBeNull();
  });
});

describe('4-week comparison', () => {
  it('returns 4 rolling windows oldest first with deltas', () => {
    const list = [act(TODAY, 'Running', 90), act(d(8), 'Running', 60), act(d(15), 'Running', 60), act(d(27), 'Yoga', 30)];
    const w = fourWeekComparison(list, TODAY);
    expect(w.map((b) => b.label)).toEqual(['3 weeks ago', '2 weeks ago', 'Last week', 'This week']);
    expect(w.map((b) => b.minutes)).toEqual([30, 60, 60, 90]);
    expect(w[0].delta).toBeNull();
    expect(w[1]).toMatchObject({ delta: 30, deltaPct: 100 });
    expect(w[2]).toMatchObject({ delta: 0, deltaPct: 0 });
    expect(w[3]).toMatchObject({ delta: 30, deltaPct: 50, start: d(6), end: TODAY });
  });
  it('percentage is null when the previous week was empty', () => {
    const w = fourWeekComparison([act(TODAY, 'Running', 30)], TODAY);
    expect(w[3]).toMatchObject({ delta: 30, deltaPct: null });
  });
});

describe('calories & lifetime', () => {
  it('estimates kcal with MET × 3.5 × kg / 200 × minutes', () => {
    expect(estimateCalories('Running', 30, 60)).toBeGreaterThan(estimateCalories('Walking', 30, 60));
    expect(estimateCalories('Yoga', 0, 60)).toBe(0);
  });
  it('lifetime stats', () => {
    const l = lifetimeStats([act(TODAY, 'Running', 90, 5), act(d(1), 'Yoga', 30, 2)]);
    expect(l).toMatchObject({ totalMinutes: 120, totalHours: 2, sessions: 2, activeDays: 2, distinctTypes: 2, longestStreak: 2, highEnergySessions: 1 });
  });
});
