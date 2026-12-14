import { describe, expect, it } from 'vitest';
import {
  parseDecimal,
  parseWholeNumber,
  validateActivityForm,
  validateActivityName,
  validateBalance,
  validateCustomDish,
  validateDate,
  validateMinutes,
  validateNotes,
  validateProfile,
  validateStudyLog,
  validateWaterMl,
  validateWeeklyGoal,
} from '../validation';
import { TODAY } from './helpers';

const err = (r: { ok: boolean; error?: string }) => (r.ok ? null : (r as { error: string }).error);

describe('parseWholeNumber / minutes', () => {
  it.each([
    ['', 'is required'],
    ['   ', 'is required'],
    ['-5', "can't be negative"],
    ['0', 'greater than zero'],
    ['12.5', 'decimals'],
    ['1e2', 'scientific notation'],
    ['1E3', 'scientific notation'],
    ['+30', '+ sign'],
    ['abc', 'digits only'],
    ['30min', 'digits only'],
    ['1441', "can't be more than 1440"],
    ['99999999', 'between 1 and 1440'],
  ])('rejects %j', (raw, msg) => {
    const r = validateMinutes(raw);
    expect(r.ok).toBe(false);
    expect(err(r)).toContain(msg);
  });

  it.each([
    ['1', 1],
    ['30', 30],
    [' 45 ', 45],
    ['1440', 1440],
    ['007', 7],
  ])('accepts %j', (raw, value) => {
    expect(validateMinutes(raw)).toEqual({ ok: true, value });
  });

  it('respects custom bounds', () => {
    expect(parseWholeNumber('5', { label: 'X', min: 10, max: 20 }).ok).toBe(false);
    expect(parseWholeNumber('0', { label: 'X', min: 0, max: 20 })).toEqual({ ok: true, value: 0 });
  });
});

describe('parseDecimal', () => {
  it('allows one decimal place only', () => {
    expect(parseDecimal('7.5', { label: 'Sleep', min: 0, max: 16 })).toEqual({ ok: true, value: 7.5 });
    expect(parseDecimal('7.25', { label: 'Sleep', min: 0, max: 16 }).ok).toBe(false);
    expect(parseDecimal('1e1', { label: 'Sleep', min: 0, max: 16 }).ok).toBe(false);
    expect(parseDecimal('-1', { label: 'Sleep', min: 0, max: 16 }).ok).toBe(false);
    expect(parseDecimal('17', { label: 'Sleep', min: 0, max: 16 }).ok).toBe(false);
  });
});

describe('validateDate', () => {
  it('accepts today and past dates', () => {
    expect(validateDate(TODAY, TODAY)).toEqual({ ok: true, value: TODAY });
    expect(validateDate('2024-02-29', TODAY).ok).toBe(true); // leap day
  });
  it('rejects impossible calendar dates with a specific message', () => {
    expect(err(validateDate('2026-02-30', TODAY))).toBe("February 2026 has only 28 days — February 30 isn't a real date.");
    expect(err(validateDate('2025-02-29', TODAY))).toContain('only 28 days');
    expect(err(validateDate('2026-04-31', TODAY))).toContain('April 2026 has only 30 days');
    expect(err(validateDate('2026-13-01', TODAY))).toContain('Month must be between');
    expect(err(validateDate('2026-00-10', TODAY))).toContain('Month must be between');
  });
  it('rejects future dates', () => {
    expect(err(validateDate('2026-12-15', TODAY))).toContain("can't be in the future");
  });
  it('rejects out-of-range years and bad formats', () => {
    expect(err(validateDate('1999-12-31', TODAY))).toBe('Year must be between 2000 and 2026.');
    expect(err(validateDate('3026-01-01', TODAY))).toContain('Year must be between');
    expect(err(validateDate('14/12/2026', TODAY))).toContain('YYYY-MM-DD');
    expect(err(validateDate('2026-1-5', TODAY))).toContain('YYYY-MM-DD');
    expect(err(validateDate('', TODAY))).toContain('required');
  });
});

describe('activity name, notes and full form', () => {
  it('accepts presets and normalises custom names', () => {
    expect(validateActivityName('Cycling', '')).toEqual({ ok: true, value: 'Cycling' });
    expect(validateActivityName('', '  cycling ')).toEqual({ ok: true, value: 'Cycling' });
    expect(validateActivityName('', 'Skipping rope')).toEqual({ ok: true, value: 'Skipping rope' });
  });
  it('rejects blank, too long and odd characters', () => {
    expect(validateActivityName('', '').ok).toBe(false);
    expect(validateActivityName('Unknown', '').ok).toBe(false);
    expect(validateActivityName('', 'x'.repeat(41)).ok).toBe(false);
    expect(validateActivityName('', '<script>').ok).toBe(false);
  });
  it('limits notes to 140 characters', () => {
    expect(validateNotes('a'.repeat(140)).ok).toBe(true);
    expect(validateNotes('a'.repeat(141)).ok).toBe(false);
  });
  it('collects every field error and never fills defaults', () => {
    const r = validateActivityForm({ date: '2026-02-30', activity: '', customActivity: '', minutes: '', energy: null, notes: '' }, TODAY);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(Object.keys(r.errors).sort()).toEqual(['activity', 'date', 'energy', 'minutes']);
  });
});

describe('other forms', () => {
  it('weekly goal 10–4200 whole minutes', () => {
    expect(validateWeeklyGoal('150')).toEqual({ ok: true, value: 150 });
    expect(validateWeeklyGoal('9').ok).toBe(false);
    expect(validateWeeklyGoal('4201').ok).toBe(false);
    expect(validateWeeklyGoal('300.5').ok).toBe(false);
  });
  it('water 50–3000 ml', () => {
    expect(validateWaterMl('250')).toEqual({ ok: true, value: 250 });
    expect(validateWaterMl('49').ok).toBe(false);
    expect(validateWaterMl('3001').ok).toBe(false);
  });
  it('study log', () => {
    expect(validateStudyLog({ date: TODAY, subject: 'Math', minutes: '45' }, TODAY).ok).toBe(true);
    const bad = validateStudyLog({ date: '2026-12-20', subject: '', minutes: '721' }, TODAY);
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(Object.keys(bad.errors).sort()).toEqual(['date', 'minutes', 'subject']);
  });
  it('balance', () => {
    expect(validateBalance({ sleep: '7.5', study: '3', recovery: '20' }).ok).toBe(true);
    expect(validateBalance({ sleep: '7.55', study: '17', recovery: '-1' }).ok).toBe(false);
  });
  it('custom dish incl. macro sanity check', () => {
    const base = { name: 'Dal khichdi', serving: '1 bowl', calories: '350', protein: '12', carbs: '55', fat: '8', veg: true, slot: 'Lunch' };
    expect(validateCustomDish(base).ok).toBe(true);
    const absurd = validateCustomDish({ ...base, protein: '200' });
    expect(absurd.ok).toBe(false);
    if (!absurd.ok) expect(absurd.errors.calories).toContain('Macros add up');
    expect(validateCustomDish({ ...base, veg: null }).ok).toBe(false);
    expect(validateCustomDish({ ...base, slot: 'Brunch' }).ok).toBe(false);
  });
  it('profile', () => {
    const ok = { name: 'Asha', weeklyGoal: '300', sleepTarget: '8', studyTarget: '4', recoveryTarget: '20', weightKg: '55', calorieGoal: '2000', climate: 'warm' };
    expect(validateProfile(ok).ok).toBe(true);
    expect(validateProfile({ ...ok, weightKg: '20', climate: 'arctic' }).ok).toBe(false);
  });
});
