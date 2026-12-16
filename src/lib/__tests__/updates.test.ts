import { describe, expect, it } from 'vitest';
import { cadenceScale, formatTick, niceScale } from '../chartScale';
import { QUOTES, quoteFor } from '../quotes';
import { nextReminder, nextSleepReminder } from '../reminderClock';
import { advanceStudyTimer, modeBlurb, phaseDurationMs, remainingMs } from '../study';
import { backupFileName, createBackup, parseBackup, sanitizeState } from '../backup';
import { DEFAULT_STUDY_TIMER } from '../defaults';
import { RINGTONES } from '../sound';
import { RINGTONE_IDS } from '../types';
import { TODAY } from './helpers';

describe('custom study timer', () => {
  const custom = { ...DEFAULT_STUDY_TIMER, mode: 'custom' as const, customFocusMin: 75, customBreakMin: 15 };

  it('uses the student’s own focus and break lengths', () => {
    expect(phaseDurationMs(custom, 'focus')).toBe(75 * 60_000);
    expect(phaseDurationMs(custom, 'break')).toBe(15 * 60_000);
    expect(modeBlurb(custom)).toBe('75 min focus · 15 min break');
    expect(modeBlurb({ ...custom, customBreakMin: 0 })).toBe('75 min focus · no break');
    expect(remainingMs({ ...custom, running: true, startedAt: 0, accumulatedMs: 0 }, 60 * 60_000)).toBe(15 * 60_000);
  });

  it('rolls into the custom break, or stops when the break is 0', () => {
    const running = { ...custom, running: true, startedAt: 0, accumulatedMs: 0 };
    const a = advanceStudyTimer(running, 75 * 60_000 + 1000);
    expect(a.completed).toBe('focus');
    expect(a.focusMinutes).toBe(75);
    expect(a.timer.phase).toBe('break');
    expect(a.timer.running).toBe(true);

    const noBreak = advanceStudyTimer({ ...running, customBreakMin: 0 }, 75 * 60_000 + 1000);
    expect(noBreak.completed).toBe('focus');
    expect(noBreak.focusMinutes).toBe(75);
    expect(noBreak.timer).toMatchObject({ phase: 'focus', running: false, startedAt: null, accumulatedMs: 0, cycles: 1 });
  });
});

describe('cadence chart scale', () => {
  it('picks round steps and always clears the tallest bar', () => {
    expect(niceScale(60)).toEqual({ top: 60, step: 15, ticks: [0, 15, 30, 45, 60] });
    const big = niceScale(207);
    expect(big.top).toBeGreaterThanOrEqual(207);
    expect(big.ticks.at(-1)).toBe(big.top);
    expect(big.ticks.length).toBeLessThanOrEqual(6);
  });

  it('labels hour-sized steps in hours', () => {
    expect(formatTick(0, 60)).toBe('0');
    expect(formatTick(120, 60)).toBe('2h');
    expect(formatTick(45, 15)).toBe('45');
  });

  it('a 180-minute day no longer collides with a 60-minute cap', () => {
    const minutes = [30, 0, 45, 180, 20, 35, 40];
    const fit = cadenceScale(minutes, 43);
    expect(fit.top).toBeGreaterThan(180);
    expect(fit.hasOutlier).toBe(true);
    const zoom = cadenceScale(minutes, 43, 'zoom');
    expect(zoom.top).toBeLessThan(fit.top);
    expect(zoom.top).toBeGreaterThanOrEqual(45);
  });

  it('an even week has no outlier and leaves headroom above the pace line', () => {
    const s = cadenceScale([30, 40, 35, 45, 0, 30, 25], 43);
    expect(s.hasOutlier).toBe(false);
    expect(s.top).toBeGreaterThan(45);
  });
});

describe('dashboard quote', () => {
  it('is deterministic per day, changes with the offset and is never a greeting', () => {
    expect(quoteFor(TODAY)).toBe(quoteFor(TODAY));
    expect(quoteFor(TODAY, 1)).not.toBe(quoteFor(TODAY));
    expect(QUOTES.length).toBeGreaterThanOrEqual(20);
    expect(new Set(QUOTES).size).toBe(QUOTES.length);
    expect(QUOTES.some((q) => /good (morning|evening|afternoon)/i.test(q))).toBe(false);
    expect(QUOTES).toContain(quoteFor(TODAY, -7));
  });
});

describe('reminder countdown', () => {
  it('wind-down fires 30 min before bedtime, tomorrow if already past or fired', () => {
    const now = new Date(2026, 11, 15, 20, 0, 0);
    const at = new Date(nextSleepReminder('23:00', now, false));
    expect([at.getDate(), at.getHours(), at.getMinutes()]).toEqual([15, 22, 30]);
    const fired = new Date(nextSleepReminder('23:00', now, true));
    expect([fired.getDate(), fired.getHours(), fired.getMinutes()]).toEqual([16, 22, 30]);
    const late = new Date(nextSleepReminder('23:00', new Date(2026, 11, 15, 23, 10), false));
    expect(late.getDate()).toBe(16);
    const midnight = new Date(nextSleepReminder('00:15', now, false));
    expect([midnight.getDate(), midnight.getHours(), midnight.getMinutes()]).toEqual([15, 23, 45]);
  });

  it('shows the soonest reminder', () => {
    expect(nextReminder({})).toBeNull();
    expect(nextReminder({ hydration: 5000, movement: 2000, sleep: 9000 })).toEqual({ key: 'movement', at: 2000 });
  });
});

describe('backup app id', () => {
  it('new backups are tagged fitstreak and backups from the brief UnWind name still restore', () => {
    const state = sanitizeState(null, TODAY).state;
    expect(JSON.parse(createBackup(state)).app).toBe('fitstreak');
    expect(backupFileName(TODAY)).toBe(`fitstreak-backup-${TODAY}.json`);
    expect(parseBackup(JSON.stringify({ app: 'unwind', version: 1, data: { activities: [] } }), TODAY).ok).toBe(true);
    expect(parseBackup(JSON.stringify({ app: 'someone-else', version: 1, data: { activities: [] } }), TODAY).ok).toBe(false);
  });
});

describe('alarm settings and backups', () => {
  it('has three ringtones', () => {
    expect(RINGTONE_IDS).toHaveLength(3);
    expect(RINGTONES.map((r) => r.id).sort()).toEqual([...RINGTONE_IDS].sort());
  });

  it('keeps valid ringtone and custom timer lengths from a backup', () => {
    const { state } = sanitizeState(
      { settings: { ringtone: 'marimba' }, studyTimer: { ...DEFAULT_STUDY_TIMER, mode: 'custom', customFocusMin: 75, customBreakMin: 0 } },
      TODAY,
    );
    expect(state.settings.ringtone).toBe('marimba');
    expect(state.studyTimer).toMatchObject({ mode: 'custom', customFocusMin: 75, customBreakMin: 0 });
  });

  it('resets bad ringtone and out-of-range lengths to defaults', () => {
    const { state } = sanitizeState(
      { settings: { ringtone: 'siren' }, studyTimer: { ...DEFAULT_STUDY_TIMER, mode: 'custom', customFocusMin: 999, customBreakMin: -5 } },
      TODAY,
    );
    expect(state.settings.ringtone).toBe('chime');
    expect(state.studyTimer.customFocusMin).toBe(DEFAULT_STUDY_TIMER.customFocusMin);
    expect(state.studyTimer.customBreakMin).toBe(DEFAULT_STUDY_TIMER.customBreakMin);
  });
});
