import { describe, expect, it } from 'vitest';
import { FOOD_CATALOG, dishById, slugify } from '../foodCatalog';
import { CUISINES } from '../types';
import { dayNutrition, proteinTargetG, recoveryPicks, scaleDish, searchDishes, isValidServing } from '../nutrition';
import { CLIMATE_BONUS, formatLitres, hydrationPct, waterGoalBreakdown, waterGoalMl, waterTotalForDate } from '../hydration';
import { advanceStudyTimer, effectiveStudyHours, formatClock, remainingMs, studySummary, syncStudyHours } from '../study';
import { DEFAULT_STUDY_TIMER } from '../defaults';
import { addDays } from '../dates';
import { TODAY } from './helpers';

describe('food catalog', () => {
  it('has 350+ dishes across all 8 cuisines', () => {
    expect(FOOD_CATALOG.length).toBeGreaterThanOrEqual(350);
    for (const c of CUISINES) expect(FOOD_CATALOG.filter((d) => d.cuisine === c).length).toBeGreaterThanOrEqual(40);
  });
  it('has unique ids and names', () => {
    expect(new Set(FOOD_CATALOG.map((d) => d.id)).size).toBe(FOOD_CATALOG.length);
    expect(new Set(FOOD_CATALOG.map((d) => d.name.toLowerCase())).size).toBe(FOOD_CATALOG.length);
  });
  it('every dish has sane nutrition values', () => {
    for (const d of FOOD_CATALOG) {
      expect(d.calories, d.name).toBeGreaterThan(0);
      expect(d.calories, d.name).toBeLessThanOrEqual(1500);
      expect(d.protein, d.name).toBeGreaterThanOrEqual(0);
      expect(d.serving.length, d.name).toBeGreaterThan(0);
      const macroKcal = d.protein * 4 + d.carbs * 4 + d.fat * 9;
      expect(macroKcal, d.name).toBeLessThan(d.calories * 1.6 + 40);
    }
  });
  it('mixes vegetarian and non-vegetarian options', () => {
    const veg = FOOD_CATALOG.filter((d) => d.veg).length;
    expect(veg).toBeGreaterThan(100);
    expect(FOOD_CATALOG.length - veg).toBeGreaterThan(100);
  });
  it('looks up by id and slugifies consistently', () => {
    expect(slugify('Chickpea and Feta Quinoa Bowl')).toBe('chickpea-and-feta-quinoa-bowl');
    expect(slugify('  Pav Bhaji!! ')).toBe('pav-bhaji');
    for (const id of ['in-poha', 'md-chickpea-and-feta-quinoa-bowl', 'am-greek-yogurt-parfait']) expect(dishById(id), id).toBeDefined();
  });
  it('search filters by text, cuisine and veg', () => {
    const paneer = searchDishes(FOOD_CATALOG, { query: 'paneer', cuisine: 'All', diet: 'veg' });
    expect(paneer.length).toBeGreaterThan(0);
    expect(paneer.every((d) => d.veg && d.name.toLowerCase().includes('paneer'))).toBe(true);
    const asian = searchDishes(FOOD_CATALOG, { query: '', cuisine: 'Asian', diet: 'all' });
    expect(asian.every((d) => d.cuisine === 'Asian')).toBe(true);
  });
});

describe('nutrition maths', () => {
  it('scales servings 0.5×–4× in half steps', () => {
    expect(scaleDish({ calories: 301, protein: 10.3, carbs: 40, fat: 9 }, 0.5)).toEqual({ calories: 151, protein: 5.2, carbs: 20, fat: 4.5 });
    expect(isValidServing(1.5)).toBe(true);
    expect(isValidServing(3)).toBe(true);
    expect(isValidServing(4)).toBe(true);
    expect(isValidServing(0.75)).toBe(false);
    expect(isValidServing(5)).toBe(false);
  });
  it('protein target rises with activity', () => {
    expect(proteinTargetG(55, 0)).toBe(55);
    expect(proteinTargetG(55, 30)).toBe(66);
    expect(proteinTargetG(55, 60)).toBe(77);
  });
  it('sums a day', () => {
    const logs = [
      { id: 'a', date: TODAY, slot: 'Lunch' as const, dishId: null, name: 'A', cuisine: 'X', servings: 1, calories: 400, protein: 20.5, carbs: 50, fat: 10, veg: true, createdAt: 1 },
      { id: 'b', date: TODAY, slot: 'Dinner' as const, dishId: null, name: 'B', cuisine: 'X', servings: 1, calories: 300, protein: 10, carbs: 30, fat: 5, veg: true, createdAt: 2 },
      { id: 'c', date: addDays(TODAY, -1), slot: 'Dinner' as const, dishId: null, name: 'C', cuisine: 'X', servings: 1, calories: 999, protein: 1, carbs: 1, fat: 1, veg: true, createdAt: 3 },
    ];
    expect(dayNutrition(logs, TODAY)).toEqual({ calories: 700, protein: 30.5, carbs: 80, fat: 15, items: 2 });
  });
  it('post-workout recovery picks are protein-dense, respect veg and are deterministic', () => {
    const plan = recoveryPicks(FOOD_CATALOG, { activeMinutes: 60, proteinRemaining: 40, diet: 'veg' });
    expect(plan.headline).toBe('Post-Workout Fast Recovery Picks');
    expect(plan.picks).toHaveLength(6);
    expect(plan.picks.every((d) => d.veg && d.protein >= 12 && d.calories <= 750)).toBe(true);
    expect(recoveryPicks(FOOD_CATALOG, { activeMinutes: 60, proteinRemaining: 40, diet: 'veg' }).picks.map((d) => d.id)).toEqual(plan.picks.map((d) => d.id));
    expect(recoveryPicks(FOOD_CATALOG, { activeMinutes: 0, proteinRemaining: 0, diet: 'all' }).headline).toBe('Rest-day fuel');
    const meat = recoveryPicks(FOOD_CATALOG, { activeMinutes: 60, proteinRemaining: 40, diet: 'nonveg' });
    expect(meat.picks.length).toBeGreaterThan(0);
    expect(meat.picks.every((d) => !d.veg)).toBe(true);
  });
});

describe('hydration', () => {
  it('goal = 35 ml/kg + 10 ml per active minute + climate bonus', () => {
    expect(waterGoalBreakdown(55, 30, 'temperate')).toEqual({ base: 1925, activity: 300, climate: 0, total: 2225 });
    expect(waterGoalMl(55, 30, 'warm')).toBe(2525);
    expect(waterGoalMl(55, 30, 'hot')).toBe(2825);
    expect(CLIMATE_BONUS).toEqual({ temperate: 0, warm: 300, hot: 600 });
  });
  it('totals and percentages', () => {
    const logs = [
      { id: '1', date: TODAY, ml: 500, createdAt: 1 },
      { id: '2', date: TODAY, ml: 250, createdAt: 2 },
      { id: '3', date: addDays(TODAY, -1), ml: 1000, createdAt: 3 },
    ];
    expect(waterTotalForDate(logs, TODAY)).toBe(750);
    expect(hydrationPct(750, 2000)).toBe(38);
    expect(hydrationPct(100, 0)).toBe(0);
    expect(formatLitres(750)).toBe('750 ml');
    expect(formatLitres(2500)).toBe('2.5 L');
    expect(formatLitres(2000)).toBe('2 L');
  });
});

describe('study', () => {
  const sessions = [
    { id: 's1', date: TODAY, subject: 'Math', minutes: 50, mode: 'deep' as const, createdAt: 1 },
    { id: 's2', date: TODAY, subject: 'Physics', minutes: 25, mode: 'pomodoro' as const, createdAt: 2 },
    { id: 's3', date: addDays(TODAY, -2), subject: 'Math', minutes: 45, mode: 'manual' as const, createdAt: 3 },
    { id: 's4', date: addDays(TODAY, -8), subject: 'Math', minutes: 600, mode: 'manual' as const, createdAt: 4 },
  ];
  it('summarises the rolling week', () => {
    const s = studySummary(sessions, TODAY);
    expect(s.todayMinutes).toBe(75);
    expect(s.weekMinutes).toBe(120);
    expect(s.weekHours).toBe(2);
    expect(s.bySubject).toEqual([
      { subject: 'Math', minutes: 95 },
      { subject: 'Physics', minutes: 25 },
    ]);
  });
  it('syncs study hours to balance without lowering manual values', () => {
    expect(syncStudyHours(undefined, TODAY, 90)).toEqual({ date: TODAY, sleepHours: 0, studyHours: 1.5, recoveryMin: 0 });
    expect(syncStudyHours({ date: TODAY, sleepHours: 8, studyHours: 4, recoveryMin: 10 }, TODAY, 90).studyHours).toBe(4);
    expect(effectiveStudyHours({ date: TODAY, sleepHours: 8, studyHours: 0.5, recoveryMin: 10 }, sessions, TODAY)).toBe(1.3);
  });
  it('formats clocks', () => {
    expect(formatClock(0)).toBe('00:00');
    expect(formatClock(25 * 60_000)).toBe('25:00');
    expect(formatClock(3_725_000)).toBe('1:02:05');
  });
  it('advances a finished focus block into its break, back-dated', () => {
    const start = 1_000_000;
    const t = { ...DEFAULT_STUDY_TIMER, mode: 'pomodoro' as const, running: true, startedAt: start, accumulatedMs: 0 };
    expect(remainingMs(t, start + 60_000)).toBe(24 * 60_000);
    expect(advanceStudyTimer(t, start + 10 * 60_000).completed).toBeNull();
    const done = advanceStudyTimer(t, start + 26 * 60_000);
    expect(done.completed).toBe('focus');
    expect(done.focusMinutes).toBe(25);
    expect(done.timer).toMatchObject({ phase: 'break', running: true, startedAt: start + 25 * 60_000, accumulatedMs: 0 });
    const breakDone = advanceStudyTimer(done.timer, start + 31 * 60_000);
    expect(breakDone.completed).toBe('break');
    expect(breakDone.timer).toMatchObject({ phase: 'focus', running: false, cycles: 1 });
  });
  it('never auto-completes a stopwatch or a paused timer', () => {
    expect(advanceStudyTimer({ ...DEFAULT_STUDY_TIMER, mode: 'stopwatch', running: true, startedAt: 0 }, 10 ** 9).completed).toBeNull();
    expect(advanceStudyTimer({ ...DEFAULT_STUDY_TIMER, running: false, accumulatedMs: 99 * 60_000 }, 10 ** 9).completed).toBeNull();
  });
});
