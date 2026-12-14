import { describe, expect, it } from 'vitest';
import { buildCoachInput, offlineCoach, sanitizeCoachInput, type CoachInput } from '../coach';
import { communityCredits, computeBadges, tierFor, TIERS } from '../badges';
import { buildSampleState } from '../sampleData';
import { emptyState } from '../defaults';
import { factAt, FACTS } from '../facts';
import { reducer } from '../../state/reducer';
import { act, TODAY } from './helpers';

const base: CoachInput = {
  name: 'Asha Rao',
  weeklyGoal: 300,
  weekTotal: 120,
  remaining: 180,
  activeDays: 3,
  streak: 2,
  daysSinceLast: 0,
  topActivity: 'Running',
  topEnergyActivity: 'Yoga',
  topEnergyAvg: 4.5,
  avgEnergy: 3.8,
  hydrationPct: 40,
  avgSleep: 6.5,
  sleepTarget: 8,
  avgStudy: 4,
  studyTarget: 4,
};

describe('coach', () => {
  it('offline coach gives 3–4 grounded tips', () => {
    const r = offlineCoach(base);
    expect(r.source).toBe('offline');
    expect(r.tips.length).toBeGreaterThanOrEqual(3);
    expect(r.tips.length).toBeLessThanOrEqual(4);
    expect(r.headline).toContain('Asha');
    expect(r.tips.map((t) => t.tag)).toEqual(expect.arrayContaining(['move', 'recover', 'hydrate']));
    expect(r.tips[0].title).toBe('180 min to your weekly goal');
  });
  it('covers no-data and inactivity states', () => {
    expect(offlineCoach({ ...base, daysSinceLast: null }).headline).toContain("first session");
    expect(offlineCoach({ ...base, daysSinceLast: 4 }).tips[0].title).toBe('Break the 4-day gap today');
    expect(offlineCoach({ ...base, remaining: 0, weekTotal: 320 }).tips[0].tag).toBe('celebrate');
  });
  it('builds input from real state', () => {
    const input = buildCoachInput(buildSampleState(TODAY), TODAY);
    expect(input).toMatchObject({ name: 'Kiran', weeklyGoal: 300, weekTotal: 190, remaining: 110, activeDays: 6 });
  });
  it('server sanitiser clamps and strips untrusted input', () => {
    expect(sanitizeCoachInput(null)).toBeNull();
    expect(sanitizeCoachInput([])).toBeNull();
    const s = sanitizeCoachInput({ name: '<b>Hi</b>{{x}}', weeklyGoal: 1e9, weekTotal: -5, hydrationPct: 'lots', topActivity: 42 });
    expect(s).toMatchObject({ name: 'bHi/bx', weeklyGoal: 4200, weekTotal: 0, hydrationPct: 0, topActivity: null });
    expect(s?.name).not.toMatch(/[<>{}]/);
  });
});

describe('milestones', () => {
  it('tiers by lifetime hours', () => {
    expect(tierFor(0).current.name).toBe('Rookie');
    expect(tierFor(4.9)).toMatchObject({ next: TIERS[1], hoursToNext: 0.1, pctToNext: 98 });
    expect(tierFor(15).current.name).toBe('Athlete');
    expect(tierFor(500)).toMatchObject({ next: null, pctToNext: 100 });
  });
  it('community credits', () => {
    expect(communityCredits({ activities: [act(TODAY, 'Sports', 60), act(TODAY, 'Yoga', 45)], breaksCompleted: 10 })).toBe(3 + 2 + 2);
  });
  it('12 badges with progress, unlocked from sample data where earned', () => {
    const badges = computeBadges(buildSampleState(TODAY), TODAY);
    expect(badges).toHaveLength(12);
    expect(badges.find((b) => b.id === 'first')?.unlocked).toBe(true);
    expect(badges.find((b) => b.id === 'goal')?.unlocked).toBe(false);
    expect(badges.every((b) => b.pct >= 0 && b.pct <= 100)).toBe(true);
    expect(computeBadges(emptyState(), TODAY).every((b) => !b.unlocked)).toBe(true);
  });
});

describe('facts', () => {
  it('rotates through one-liners', () => {
    expect(FACTS.length).toBeGreaterThanOrEqual(20);
    expect(factAt(0)).toBe(FACTS[0]);
    expect(factAt(FACTS.length)).toBe(FACTS[0]);
    expect(FACTS.every((f) => f.length <= 160)).toBe(true);
  });
});

describe('reducer', () => {
  it('is pure and handles every wellness action', () => {
    const s0 = emptyState();
    const frozen = JSON.stringify(s0);
    let s = reducer(s0, { type: 'water/add', log: { id: 'w', date: TODAY, ml: 250, createdAt: 1 } });
    s = reducer(s, { type: 'task/add', task: { id: 't', text: 'Revise', done: false, createdAt: 1 } });
    s = reducer(s, { type: 'task/toggle', id: 't' });
    s = reducer(s, { type: 'breaks/increment' });
    s = reducer(s, { type: 'study/add', session: { id: 'st', date: TODAY, subject: 'Math', minutes: 90, mode: 'manual', createdAt: 1 } });
    expect(JSON.stringify(s0)).toBe(frozen);
    expect(s.water).toHaveLength(1);
    expect(s.tasks[0].done).toBe(true);
    expect(s.breaksCompleted).toBe(1);
    expect(s.balance[TODAY].studyHours).toBe(1.5);
    s = reducer(s, { type: 'water/remove', id: 'w' });
    s = reducer(s, { type: 'task/remove', id: 't' });
    expect(s.water).toHaveLength(0);
    expect(s.tasks).toHaveLength(0);
    expect(reducer(s, { type: 'state/replace', state: s0 })).toBe(s0);
  });
});
