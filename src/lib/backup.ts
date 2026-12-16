/**
 * JSON backup export and strictly validated / sanitised import.
 * Every field is rebuilt from scratch: unknown keys (including __proto__) are
 * dropped, invalid records are skipped and counted, and settings fall back to
 * safe defaults field-by-field.
 */
import { isValidISODate } from './dates';
import {
  CUSTOM_BREAK,
  CUSTOM_FOCUS,
  CUSTOM_MOVE,
  DEFAULT_MOVE_TIMER,
  DEFAULT_REMINDERS,
  DEFAULT_SETTINGS,
  DEFAULT_STUDY_TIMER,
  emptyState,
} from './defaults';
import { SAFE_ID_RE, uid, type IdFactory } from './ids';
import { DEFAULT_SUBJECTS, STUDY_MODES } from './study';
import {
  CUISINES,
  MEAL_SLOTS,
  RINGTONE_IDS,
  type Activity,
  type AppState,
  type DayBalance,
  type Dish,
  type FoodLog,
  type MoveTimerState,
  type ReminderSettings,
  type Settings,
  type StudySession,
  type StudyTask,
  type StudyTimerState,
  type WaterLog,
} from './types';
import { cleanText, validateActivityName, validateDate, validateSubject } from './validation';

export const BACKUP_APP = 'fitstreak';
/** Backups made while the app was briefly called UnWind are still accepted. */
const BACKUP_APPS: readonly unknown[] = [BACKUP_APP, 'unwind'];
export const BACKUP_VERSION = 1;
export const MAX_BACKUP_BYTES = 5_000_000;
const MAX_RECORDS = 10_000;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isNum = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v.slice(0, MAX_RECORDS) : []);

export interface SanitizeReport {
  kept: Record<string, number>;
  dropped: Record<string, number>;
  settingsReset: string[];
}

export function createBackup(state: AppState, now: number = Date.now()): string {
  return JSON.stringify(
    { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: new Date(now).toISOString(), data: state },
    null,
    2,
  );
}

export function backupFileName(today: string): string {
  return `fitstreak-backup-${today}.json`;
}

function safeId(v: unknown, prefix: string, used: Set<string>, makeId: IdFactory): string {
  let id = typeof v === 'string' && SAFE_ID_RE.test(v) ? v : makeId(prefix);
  while (used.has(id)) id = makeId(prefix);
  used.add(id);
  return id;
}

function sanitizeActivities(raw: unknown, today: string, makeId: IdFactory, report: SanitizeReport): Activity[] {
  const used = new Set<string>();
  const out: Activity[] = [];
  let dropped = 0;
  arr(raw).forEach((r, i) => {
    if (!isObj(r)) return void dropped++;
    const date = typeof r.date === 'string' ? validateDate(r.date, today) : null;
    const name = typeof r.activity === 'string' ? validateActivityName(r.activity, r.activity) : null;
    if (!date?.ok || !name?.ok || !isInt(r.minutes, 1, 1440) || !isInt(r.energy, 1, 5)) return void dropped++;
    const notes = cleanText(r.notes, 140);
    out.push({
      id: safeId(r.id, 'act', used, makeId),
      date: date.value,
      activity: name.value,
      minutes: r.minutes,
      energy: r.energy as Activity['energy'],
      notes,
      createdAt: isNum(r.createdAt, 0, 8.64e15) ? Math.floor(r.createdAt) : i,
      source: r.source === 'timer' || r.source === 'import' || r.source === 'sample' ? r.source : 'manual',
    });
  });
  report.kept.activities = out.length;
  report.dropped.activities = dropped;
  return out;
}

function sanitizeSettings(raw: unknown, report: SanitizeReport): Settings {
  const s = isObj(raw) ? raw : {};
  const out: Settings = { ...DEFAULT_SETTINGS };
  const reset = (k: keyof Settings) => {
    if (k in s) report.settingsReset.push(k);
  };
  const name = cleanText(s.name, 30);
  if (name.length >= 1) out.name = name;
  else reset('name');
  if (isInt(s.weeklyGoal, 10, 4200)) out.weeklyGoal = s.weeklyGoal;
  else reset('weeklyGoal');
  if (isNum(s.sleepTarget, 4, 12)) out.sleepTarget = s.sleepTarget;
  else reset('sleepTarget');
  if (isNum(s.studyTarget, 0.5, 16)) out.studyTarget = s.studyTarget;
  else reset('studyTarget');
  if (isInt(s.recoveryTarget, 5, 240)) out.recoveryTarget = s.recoveryTarget;
  else reset('recoveryTarget');
  if (isInt(s.weightKg, 25, 250)) out.weightKg = s.weightKg;
  else reset('weightKg');
  if (isInt(s.calorieGoal, 1000, 5000)) out.calorieGoal = s.calorieGoal;
  else reset('calorieGoal');
  if (s.climate === 'temperate' || s.climate === 'warm' || s.climate === 'hot') out.climate = s.climate;
  else reset('climate');
  if (s.theme === 'light' || s.theme === 'dark') out.theme = s.theme;
  if (typeof s.soundOn === 'boolean') out.soundOn = s.soundOn;
  if ((RINGTONE_IDS as readonly unknown[]).includes(s.ringtone)) out.ringtone = s.ringtone as Settings['ringtone'];
  return out;
}

function sanitizeBalance(raw: unknown, today: string, report: SanitizeReport): Record<string, DayBalance> {
  const out: Record<string, DayBalance> = {};
  let dropped = 0;
  if (isObj(raw)) {
    for (const [key, v] of Object.entries(raw).slice(0, MAX_RECORDS)) {
      if (!isValidISODate(key) || key > today || !isObj(v)) {
        dropped++;
        continue;
      }
      if (!isNum(v.sleepHours, 0, 16) || !isNum(v.studyHours, 0, 16) || !isInt(v.recoveryMin, 0, 600)) {
        dropped++;
        continue;
      }
      out[key] = {
        date: key,
        sleepHours: Math.round(v.sleepHours * 10) / 10,
        studyHours: Math.round(v.studyHours * 10) / 10,
        recoveryMin: v.recoveryMin,
      };
    }
  }
  report.kept.balance = Object.keys(out).length;
  report.dropped.balance = dropped;
  return out;
}

function sanitizeWater(raw: unknown, today: string, makeId: IdFactory, report: SanitizeReport): WaterLog[] {
  const used = new Set<string>();
  const out: WaterLog[] = [];
  let dropped = 0;
  arr(raw).forEach((r, i) => {
    if (!isObj(r) || typeof r.date !== 'string' || !validateDate(r.date, today).ok || !isInt(r.ml, 1, 5000))
      return void dropped++;
    out.push({
      id: safeId(r.id, 'wat', used, makeId),
      date: r.date,
      ml: r.ml,
      createdAt: isNum(r.createdAt, 0, 8.64e15) ? Math.floor(r.createdAt) : i,
    });
  });
  report.kept.water = out.length;
  report.dropped.water = dropped;
  return out;
}

function sanitizeFood(raw: unknown, today: string, makeId: IdFactory, report: SanitizeReport): FoodLog[] {
  const used = new Set<string>();
  const out: FoodLog[] = [];
  let dropped = 0;
  arr(raw).forEach((r, i) => {
    if (!isObj(r)) return void dropped++;
    const name = cleanText(r.name, 60);
    if (
      typeof r.date !== 'string' ||
      !validateDate(r.date, today).ok ||
      !(MEAL_SLOTS as unknown[]).includes(r.slot) ||
      name.length < 2 ||
      !isNum(r.servings, 0.25, 4) ||
      !isNum(r.calories, 0, 10000) ||
      !isNum(r.protein, 0, 1000) ||
      !isNum(r.carbs, 0, 1000) ||
      !isNum(r.fat, 0, 1000) ||
      typeof r.veg !== 'boolean'
    )
      return void dropped++;
    out.push({
      id: safeId(r.id, 'food', used, makeId),
      date: r.date,
      slot: r.slot as FoodLog['slot'],
      dishId: typeof r.dishId === 'string' && SAFE_ID_RE.test(r.dishId) ? r.dishId : null,
      name,
      cuisine: cleanText(r.cuisine, 30) || 'Homemade',
      servings: r.servings,
      calories: Math.round(r.calories),
      protein: r.protein,
      carbs: r.carbs,
      fat: r.fat,
      veg: r.veg,
      createdAt: isNum(r.createdAt, 0, 8.64e15) ? Math.floor(r.createdAt) : i,
    });
  });
  report.kept.food = out.length;
  report.dropped.food = dropped;
  return out;
}

function sanitizeDishes(raw: unknown, makeId: IdFactory, report: SanitizeReport): Dish[] {
  const used = new Set<string>();
  const out: Dish[] = [];
  let dropped = 0;
  arr(raw).forEach((r) => {
    if (!isObj(r)) return void dropped++;
    const name = cleanText(r.name, 40);
    const serving = cleanText(r.serving, 30);
    if (
      name.length < 2 ||
      serving.length < 1 ||
      !isInt(r.calories, 1, 3000) ||
      !isNum(r.protein, 0, 300) ||
      !isNum(r.carbs, 0, 500) ||
      !isNum(r.fat, 0, 300) ||
      typeof r.veg !== 'boolean'
    )
      return void dropped++;
    out.push({
      id: safeId(r.id, 'dish', used, makeId),
      name,
      cuisine: (CUISINES as unknown[]).includes(r.cuisine) ? (r.cuisine as Dish['cuisine']) : 'Homemade',
      calories: r.calories,
      protein: r.protein,
      carbs: r.carbs,
      fat: r.fat,
      serving,
      veg: r.veg,
    });
  });
  report.kept.customDishes = out.length;
  report.dropped.customDishes = dropped;
  return out;
}

function sanitizeStudy(raw: unknown, today: string, makeId: IdFactory, report: SanitizeReport): StudySession[] {
  const used = new Set<string>();
  const out: StudySession[] = [];
  let dropped = 0;
  arr(raw).forEach((r, i) => {
    if (!isObj(r)) return void dropped++;
    const subject = typeof r.subject === 'string' ? validateSubject(r.subject) : null;
    if (typeof r.date !== 'string' || !validateDate(r.date, today).ok || !subject?.ok || !isInt(r.minutes, 1, 720))
      return void dropped++;
    const mode = r.mode === 'manual' || (typeof r.mode === 'string' && r.mode in STUDY_MODES) ? r.mode : 'manual';
    out.push({
      id: safeId(r.id, 'study', used, makeId),
      date: r.date,
      subject: subject.value,
      minutes: r.minutes,
      mode: mode as StudySession['mode'],
      createdAt: isNum(r.createdAt, 0, 8.64e15) ? Math.floor(r.createdAt) : i,
    });
  });
  report.kept.study = out.length;
  report.dropped.study = dropped;
  return out;
}

function sanitizeTasks(raw: unknown, makeId: IdFactory, report: SanitizeReport): StudyTask[] {
  const used = new Set<string>();
  const out: StudyTask[] = [];
  let dropped = 0;
  arr(raw)
    .slice(0, 200)
    .forEach((r, i) => {
      if (!isObj(r)) return void dropped++;
      const text = cleanText(r.text, 80);
      if (text.length < 1 || typeof r.done !== 'boolean') return void dropped++;
      out.push({
        id: safeId(r.id, 'task', used, makeId),
        text,
        done: r.done,
        createdAt: isNum(r.createdAt, 0, 8.64e15) ? Math.floor(r.createdAt) : i,
      });
    });
  report.kept.tasks = out.length;
  report.dropped.tasks = dropped;
  return out;
}

function sanitizeStudyTimer(raw: unknown): StudyTimerState {
  if (!isObj(raw)) return { ...DEFAULT_STUDY_TIMER };
  const mode = typeof raw.mode === 'string' && raw.mode in STUDY_MODES ? (raw.mode as StudyTimerState['mode']) : 'pomodoro';
  const subject = typeof raw.subject === 'string' && validateSubject(raw.subject).ok ? cleanText(raw.subject, 30) : DEFAULT_SUBJECTS[0];
  const running = raw.running === true && isNum(raw.startedAt, 0, 8.64e15);
  return {
    mode,
    phase: raw.phase === 'break' ? 'break' : 'focus',
    running,
    startedAt: running ? (raw.startedAt as number) : null,
    accumulatedMs: isNum(raw.accumulatedMs, 0, 86_400_000) ? raw.accumulatedMs : 0,
    subject,
    cycles: isInt(raw.cycles, 0, 1000) ? raw.cycles : 0,
    customFocusMin: isInt(raw.customFocusMin, CUSTOM_FOCUS.min, CUSTOM_FOCUS.max) ? raw.customFocusMin : DEFAULT_STUDY_TIMER.customFocusMin,
    customBreakMin: isInt(raw.customBreakMin, CUSTOM_BREAK.min, CUSTOM_BREAK.max) ? raw.customBreakMin : DEFAULT_STUDY_TIMER.customBreakMin,
  };
}

function sanitizeMoveTimer(raw: unknown): MoveTimerState {
  if (!isObj(raw)) return { ...DEFAULT_MOVE_TIMER };
  const running = raw.running === true && isNum(raw.startedAt, 0, 8.64e15);
  const activity = typeof raw.activity === 'string' ? validateActivityName(raw.activity, raw.activity) : null;
  return {
    running,
    startedAt: running ? (raw.startedAt as number) : null,
    accumulatedMs: isNum(raw.accumulatedMs, 0, 86_400_000) ? raw.accumulatedMs : 0,
    label: cleanText(raw.label, 40) || DEFAULT_MOVE_TIMER.label,
    activity: activity?.ok ? activity.value : DEFAULT_MOVE_TIMER.activity,
    targetMin: isInt(raw.targetMin, CUSTOM_MOVE.min, CUSTOM_MOVE.max) ? raw.targetMin : null,
    isBreak: raw.isBreak === true,
  };
}

function sanitizeReminders(raw: unknown): ReminderSettings {
  if (!isObj(raw)) return { ...DEFAULT_REMINDERS };
  return {
    hydration: raw.hydration === true,
    movement: raw.movement === true,
    posture: raw.posture === true,
    sleep: raw.sleep === true,
    hydrationEveryMin: isInt(raw.hydrationEveryMin, 15, 240) ? raw.hydrationEveryMin : DEFAULT_REMINDERS.hydrationEveryMin,
    movementEveryMin: isInt(raw.movementEveryMin, 15, 240) ? raw.movementEveryMin : DEFAULT_REMINDERS.movementEveryMin,
    postureEveryMin: isInt(raw.postureEveryMin, 10, 240) ? raw.postureEveryMin : DEFAULT_REMINDERS.postureEveryMin,
    sleepAt: typeof raw.sleepAt === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw.sleepAt) ? raw.sleepAt : DEFAULT_REMINDERS.sleepAt,
  };
}

/** Rebuild a full, valid AppState from untrusted data. */
export function sanitizeState(
  raw: unknown,
  today: string,
  makeId: IdFactory = uid,
): { state: AppState; report: SanitizeReport } {
  const report: SanitizeReport = { kept: {}, dropped: {}, settingsReset: [] };
  const d = isObj(raw) ? raw : {};
  const base = emptyState();
  const state: AppState = {
    ...base,
    activities: sanitizeActivities(d.activities, today, makeId, report),
    settings: sanitizeSettings(d.settings, report),
    balance: sanitizeBalance(d.balance, today, report),
    water: sanitizeWater(d.water, today, makeId, report),
    food: sanitizeFood(d.food, today, makeId, report),
    customDishes: sanitizeDishes(d.customDishes, makeId, report),
    study: sanitizeStudy(d.study, today, makeId, report),
    tasks: sanitizeTasks(d.tasks, makeId, report),
    studyTimer: sanitizeStudyTimer(d.studyTimer),
    moveTimer: sanitizeMoveTimer(d.moveTimer),
    breaksCompleted: isInt(d.breaksCompleted, 0, 1_000_000) ? d.breaksCompleted : 0,
    reminders: sanitizeReminders(d.reminders),
  };
  return { state, report };
}

export type BackupParse =
  | { ok: true; state: AppState; report: SanitizeReport }
  | { ok: false; error: string };

/** Parse a backup file's text. Accepts the wrapped export format or a bare state object. */
export function parseBackup(text: string, today: string, makeId: IdFactory = uid): BackupParse {
  if (typeof text !== 'string' || text.trim() === '') return { ok: false, error: 'The file is empty.' };
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, error: 'That file is too large (over 5 MB).' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, error: "This isn't a valid JSON backup file." };
  }
  if (!isObj(parsed)) return { ok: false, error: 'Backup must be a JSON object.' };
  let data: unknown = parsed;
  if ('app' in parsed || 'data' in parsed) {
    if (!BACKUP_APPS.includes(parsed.app)) return { ok: false, error: "This backup wasn't created by FitStreak." };
    if (typeof parsed.version !== 'number' || parsed.version > BACKUP_VERSION)
      return { ok: false, error: 'This backup comes from a newer, unsupported version of FitStreak.' };
    data = parsed.data;
  }
  if (!isObj(data) || !Array.isArray(data.activities))
    return { ok: false, error: 'Backup is missing the activities list.' };
  const { state, report } = sanitizeState(data, today, makeId);
  return { ok: true, state, report };
}
