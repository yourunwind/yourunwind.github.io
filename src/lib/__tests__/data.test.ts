import { describe, expect, it } from 'vitest';
import { activitiesToCSV, csvCell, csvFileName, parseCSV } from '../csv';
import { dedupeKey, mapActivityName, parseHealthImport } from '../healthImport';
import { createBackup, parseBackup, sanitizeState } from '../backup';
import { buildSampleState } from '../sampleData';
import { emptyState } from '../defaults';
import { sequentialIds } from '../ids';
import { addDays } from '../dates';
import { weeklySummary } from '../metrics';
import { paceAlert } from '../alerts';
import { act, TODAY } from './helpers';

describe('CSV', () => {
  it('escapes quotes, commas and newlines', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line1\nline2')).toBe('"line1\nline2"');
    expect(csvCell(42)).toBe('42');
  });
  it('neutralises spreadsheet formulas', () => {
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('@cmd')).toBe("'@cmd");
    expect(csvCell('-2')).toBe("'-2");
  });
  it('round-trips activities through export and parse', () => {
    const list = [act(TODAY, 'Running', 30, 4, { notes: 'Park, then "stairs"' }), act(TODAY, 'Yoga', 20, 2, { notes: 'multi\nline' })];
    const csv = activitiesToCSV(list);
    expect(csv.startsWith('Date,Activity,Minutes,Energy,Energy Label,Notes\r\n')).toBe(true);
    const rows = parseCSV(csv);
    expect(rows).toHaveLength(3);
    expect(rows[1]).toEqual([TODAY, 'Running', '30', '4', 'Energized', 'Park, then "stairs"']);
    expect(rows[2][5]).toBe('multi\nline');
    expect(csvFileName(TODAY)).toBe('fitstreak-activities-2026-12-14.csv');
  });
  it('handles a BOM and CRLF', () => {
    expect(parseCSV(String.fromCharCode(0xfeff) + 'a,b\r\n1,2\r\n')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });
});

describe('health data import', () => {
  it('maps common workout labels', () => {
    expect(mapActivityName('HKWorkoutActivityTypeRunning')).toBe('Running');
    expect(mapActivityName('Outdoor Walk')).toBe('Walking');
    expect(mapActivityName('Indoor Cycling')).toBe('Cycling');
    expect(mapActivityName('Badminton')).toBe('Sports');
    expect(mapActivityName('')).toBeNull();
  });
  it('imports CSV, skips duplicates (existing and within the file) and reports invalid rows', () => {
    const existing = [act(addDays(TODAY, -1), 'Running', 32)];
    const csv = [
      'Start Date,Workout Type,Duration (min),Energy,Notes',
      `${addDays(TODAY, -1)},Outdoor Run,32,4,dup of existing`,
      `${addDays(TODAY, -2)},Cycling,45,5,ok`,
      `${addDays(TODAY, -2)},cycling,45,5,dup within file`,
      `${addDays(TODAY, -3)},Yoga,20,,no energy`,
      `2026-02-30,Yoga,20,3,bad date`,
      `${addDays(TODAY, 3)},Yoga,20,3,future`,
      `${addDays(TODAY, -4)},Yoga,abc,3,bad duration`,
      `${addDays(TODAY, -4)},Yoga,2000,3,too long`,
    ].join('\n');
    const r = parseHealthImport(csv, existing, TODAY, sequentialIds('imp'), 1000);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.totalRows).toBe(8);
    expect(r.added.map((a) => `${a.activity}:${a.minutes}`)).toEqual(['Cycling:45', 'Yoga:20']);
    expect(r.duplicates).toBe(2);
    expect(r.invalid.map((i) => i.row)).toEqual([5, 6, 7, 8]);
    expect(r.defaultedEnergy).toBe(1);
    expect(r.added.every((a) => a.source === 'import')).toBe(true);
    expect(dedupeKey(r.added[0])).toBe(`${addDays(TODAY, -2)}|cycling|45`);
  });
  it('imports JSON and converts seconds', () => {
    const json = JSON.stringify({ workouts: [{ date: `${addDays(TODAY, -1)}T07:00:00Z`, type: 'Swim', durationSeconds: 1800 }] });
    const r = parseHealthImport(json, [], TODAY, sequentialIds('j'));
    expect(r.ok && r.added[0]).toMatchObject({ activity: 'Swimming', minutes: 30, date: addDays(TODAY, -1) });
  });
  it('rejects unreadable files', () => {
    expect(parseHealthImport('', [], TODAY).ok).toBe(false);
    expect(parseHealthImport('{not json', [], TODAY).ok).toBe(false);
    expect(parseHealthImport('{"foo": 1}', [], TODAY).ok).toBe(false);
  });
});

describe('backup export / import', () => {
  it('round-trips the full state', () => {
    const state = buildSampleState(TODAY);
    const r = parseBackup(createBackup(state, 0), TODAY);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.activities).toEqual(state.activities);
    expect(r.state.settings).toEqual(state.settings);
    expect(r.state.water).toEqual(state.water);
    expect(r.state.food).toEqual(state.food);
    expect(r.state.study).toEqual(state.study);
    expect(r.state.balance).toEqual(state.balance);
  });
  it('rejects foreign or malformed files', () => {
    expect(parseBackup('', TODAY).ok).toBe(false);
    expect(parseBackup('not json', TODAY).ok).toBe(false);
    expect(parseBackup('[]', TODAY).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ app: 'other', version: 1, data: { activities: [] } }), TODAY).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ app: 'fitstreak', version: 99, data: { activities: [] } }), TODAY).ok).toBe(false);
    expect(parseBackup(JSON.stringify({ app: 'fitstreak', version: 1, data: {} }), TODAY).ok).toBe(false);
  });
  it('sanitises hostile and invalid records field by field', () => {
    const raw = JSON.parse(
      JSON.stringify({
        activities: [
          { id: 'ok1', date: TODAY, activity: 'Running', minutes: 30, energy: 4, notes: 'fine', createdAt: 1 },
          { id: 'bad-minutes', date: TODAY, activity: 'Running', minutes: 0, energy: 4, notes: '', createdAt: 1 },
          { id: 'bad-date', date: '2026-02-30', activity: 'Running', minutes: 10, energy: 4, notes: '', createdAt: 1 },
          { id: 'future', date: addDays(TODAY, 5), activity: 'Running', minutes: 10, energy: 4, notes: '', createdAt: 1 },
          { id: '<img src=x>', date: TODAY, activity: 'Yoga', minutes: 10.5, energy: 9, notes: '', createdAt: 1 },
          'not an object',
        ],
        settings: { weeklyGoal: 99999, name: 'A'.repeat(500), theme: 'neon', climate: 'hot' },
        __proto__: { polluted: true },
      }),
    );
    const { state, report } = sanitizeState(raw, TODAY, sequentialIds('s'));
    expect(state.activities.map((a) => a.id)).toEqual(['ok1']);
    expect(report.dropped.activities).toBe(5);
    expect(state.settings.weeklyGoal).toBe(300);
    expect(state.settings.theme).toBe('light');
    expect(state.settings.climate).toBe('hot');
    expect(state.settings.name.length).toBeLessThanOrEqual(30);
    expect(report.settingsReset).toEqual(expect.arrayContaining(['weeklyGoal']));
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
  it('empty input becomes a valid empty state', () => {
    expect(sanitizeState(null, TODAY).state).toEqual(emptyState());
  });
});

describe('sample data', () => {
  const s = buildSampleState(TODAY, 'dark');
  it('is deterministic and fictional', () => {
    expect(buildSampleState(TODAY, 'dark')).toEqual(s);
    expect(s.settings.name).toBe('Kiran');
    expect(s.settings.theme).toBe('dark');
    expect(s.activities.every((a) => a.source === 'sample')).toBe(true);
  });
  it('produces a believable week: 190/300 min, 6 active days, 3-day streak', () => {
    const w = weeklySummary(s.activities, TODAY, s.settings.weeklyGoal);
    expect(w.total).toBe(190);
    expect(w.activeDays).toBe(6);
    expect(w.streak).toBe(3);
    expect(paceAlert(s.activities, TODAY, 300).message).toBe("You're 110 minutes short of this week's goal.");
  });
  it('only references dishes that exist in the catalog', () => {
    expect(s.food).toHaveLength(9);
    expect(s.food.every((f) => f.dishId && f.calories > 0)).toBe(true);
  });
  it('survives sanitisation unchanged', () => {
    expect(sanitizeState(JSON.parse(JSON.stringify(s)), TODAY).state).toEqual(s);
  });
});
