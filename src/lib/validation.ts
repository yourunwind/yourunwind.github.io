/**
 * Strict, side-effect-free validators for every form in FitStreak.
 * Validators take the RAW string the user typed so we can explain exactly
 * what is wrong (decimals, scientific notation, signs…) instead of silently
 * coercing to a default.
 */
import { daysInMonth, monthName, parseISODate } from './dates';
import {
  PRESET_ACTIVITIES,
  type ActivityDraft,
  type Climate,
  type Energy,
  type MealSlot,
  MEAL_SLOTS,
} from './types';

export type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = <T = never>(error: string): Result<T> => ({ ok: false, error });

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

/** Remove control characters and trim. Keeps normal punctuation & emoji. */
export function cleanText(value: unknown, max = 500): string {
  if (typeof value !== 'string') return '';
  return value.replace(CONTROL_CHARS, '').trim().slice(0, max);
}

interface NumberOpts {
  label: string;
  min: number;
  max: number;
}

/**
 * Parse a strictly whole, unsigned integer. Rejects blanks, signs (+/-),
 * decimals (12.5), scientific notation (1e2), separators and stray characters.
 */
export function parseWholeNumber(raw: string, { label, min, max }: NumberOpts): Result<number> {
  const s = (raw ?? '').trim();
  if (s === '') return fail(`${label} is required.`);
  if (/[eE]/.test(s) && /\d/.test(s))
    return fail(`${label} must be a plain whole number — scientific notation like 1e2 isn't allowed.`);
  if (s.startsWith('+')) return fail(`${label} can't include a + sign. Enter digits only.`);
  if (s.startsWith('-') || s.startsWith('−')) return fail(`${label} can't be negative.`);
  if (/[.,]/.test(s)) return fail(`${label} must be a whole number — decimals like 12.5 aren't allowed.`);
  if (!/^\d+$/.test(s)) return fail(`${label} must contain digits only.`);
  if (s.length > 7) return fail(`${label} must be between ${min} and ${max}.`);
  const n = Number(s);
  if (n === 0 && min > 0) return fail(`${label} must be greater than zero.`);
  if (n < min) return fail(`${label} must be at least ${min}.`);
  if (n > max) return fail(`${label} can't be more than ${max}.`);
  return ok(n);
}

/** Parse a non-negative decimal with a limited number of decimal places. */
export function parseDecimal(
  raw: string,
  { label, min, max, decimals = 1 }: NumberOpts & { decimals?: number },
): Result<number> {
  const s = (raw ?? '').trim();
  if (s === '') return fail(`${label} is required.`);
  if (/[eE]/.test(s) && /\d/.test(s))
    return fail(`${label} must be a plain number — scientific notation isn't allowed.`);
  if (s.startsWith('+')) return fail(`${label} can't include a + sign.`);
  if (s.startsWith('-') || s.startsWith('−')) return fail(`${label} can't be negative.`);
  const re = new RegExp(`^\\d{1,5}(\\.\\d{1,${decimals}})?$`);
  if (!re.test(s))
    return fail(`${label} must be a number with at most ${decimals} decimal place${decimals === 1 ? '' : 's'}.`);
  const n = Number(s);
  if (n < min) return fail(`${label} must be at least ${min}.`);
  if (n > max) return fail(`${label} can't be more than ${max}.`);
  return ok(n);
}

export interface DateOpts {
  label?: string;
  minYear?: number;
  allowFuture?: boolean;
}

/**
 * Validate a local calendar date string (YYYY-MM-DD) against `today`.
 * Rejects malformed input, impossible dates (Feb 30), out-of-range years and
 * (by default) future dates.
 */
export function validateDate(raw: string, today: string, opts: DateOpts = {}): Result<string> {
  const { label = 'Date', minYear = 2000, allowFuture = false } = opts;
  const s = (raw ?? '').trim();
  if (s === '') return fail(`${label} is required.`);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return fail(`${label} must use the format YYYY-MM-DD.`);
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const currentYear = Number(today.slice(0, 4));
  if (y < minYear || y > currentYear + (allowFuture ? 1 : 0))
    return fail(`Year must be between ${minYear} and ${currentYear}.`);
  if (mo < 1 || mo > 12) return fail(`Month must be between 01 and 12.`);
  const dim = daysInMonth(y, mo);
  if (d < 1 || d > dim)
    return fail(`${monthName(mo)} ${y} has only ${dim} days — ${monthName(mo)} ${d} isn't a real date.`);
  if (!parseISODate(s)) return fail(`${label} isn't a valid calendar date.`);
  if (!allowFuture && s > today) return fail(`${label} can't be in the future. Log today or an earlier day.`);
  return ok(s);
}

const CUSTOM_ACTIVITY_RE = /^[\p{L}\p{N} '&/().,+-]+$/u;

export function normalizeActivityName(name: string): string {
  const cleaned = cleanText(name, 60).replace(/\s+/g, ' ');
  const preset = PRESET_ACTIVITIES.find((p) => p.toLowerCase() === cleaned.toLowerCase());
  return preset ?? cleaned;
}

export function validateActivityName(preset: string, custom: string): Result<string> {
  const c = (custom ?? '').trim();
  if (c !== '') {
    if (c.length > 40) return fail('Custom activity must be 40 characters or fewer.');
    if (c.length < 2) return fail('Custom activity must be at least 2 characters.');
    if (!CUSTOM_ACTIVITY_RE.test(c))
      return fail("Custom activity can use letters, numbers, spaces and - ' & / ( ) . , + only.");
    return ok(normalizeActivityName(c));
  }
  if ((PRESET_ACTIVITIES as readonly string[]).includes(preset)) return ok(preset);
  return fail('Pick an activity or type a custom one.');
}

export function validateEnergy(value: unknown): Result<Energy> {
  if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 5)
    return ok(value as Energy);
  return fail('Choose how you felt afterwards (1–5).');
}

export function validateNotes(raw: string): Result<string> {
  const s = cleanText(raw, 1000);
  if (s.length > 140) return fail(`Notes must be 140 characters or fewer (currently ${s.length}).`);
  return ok(s);
}

export const MINUTES_MIN = 1;
export const MINUTES_MAX = 1440;

export function validateMinutes(raw: string): Result<number> {
  return parseWholeNumber(raw, { label: 'Active minutes', min: MINUTES_MIN, max: MINUTES_MAX });
}

export interface ActivityFormInput {
  date: string;
  activity: string;
  customActivity: string;
  minutes: string;
  energy: number | null;
  notes: string;
}

export type ActivityField = 'date' | 'activity' | 'minutes' | 'energy' | 'notes';
export type FieldErrors<K extends string> = Partial<Record<K, string>>;

export type FormResult<T, K extends string> =
  | { ok: true; value: T }
  | { ok: false; errors: FieldErrors<K> };

export function validateActivityForm(
  input: ActivityFormInput,
  today: string,
): FormResult<Omit<ActivityDraft, 'source'>, ActivityField> {
  const errors: FieldErrors<ActivityField> = {};
  const date = validateDate(input.date, today);
  const activity = validateActivityName(input.activity, input.customActivity);
  const minutes = validateMinutes(input.minutes);
  const energy = validateEnergy(input.energy);
  const notes = validateNotes(input.notes);
  if (!date.ok) errors.date = date.error;
  if (!activity.ok) errors.activity = activity.error;
  if (!minutes.ok) errors.minutes = minutes.error;
  if (!energy.ok) errors.energy = energy.error;
  if (!notes.ok) errors.notes = notes.error;
  if (date.ok && activity.ok && minutes.ok && energy.ok && notes.ok) {
    return {
      ok: true,
      value: {
        date: date.value,
        activity: activity.value,
        minutes: minutes.value,
        energy: energy.value,
        notes: notes.value,
      },
    };
  }
  return { ok: false, errors };
}

export const GOAL_MIN = 10;
export const GOAL_MAX = 4200;
export const GOAL_PRESETS = [150, 210, 300, 420];

export function validateWeeklyGoal(raw: string): Result<number> {
  return parseWholeNumber(raw, { label: 'Weekly goal', min: GOAL_MIN, max: GOAL_MAX });
}

export function validateWaterMl(raw: string): Result<number> {
  return parseWholeNumber(raw, { label: 'Water amount (ml)', min: 50, max: 3000 });
}

export function validateSubject(raw: string): Result<string> {
  const s = cleanText(raw, 100).replace(/\s+/g, ' ');
  if (s === '') return fail('Subject is required.');
  if (s.length > 30) return fail('Subject must be 30 characters or fewer.');
  if (!CUSTOM_ACTIVITY_RE.test(s)) return fail('Subject can use letters, numbers and basic punctuation only.');
  return ok(s);
}

export interface StudyLogInput {
  date: string;
  subject: string;
  minutes: string;
}

export function validateStudyLog(
  input: StudyLogInput,
  today: string,
): FormResult<{ date: string; subject: string; minutes: number }, 'date' | 'subject' | 'minutes'> {
  const errors: FieldErrors<'date' | 'subject' | 'minutes'> = {};
  const date = validateDate(input.date, today);
  const subject = validateSubject(input.subject);
  const minutes = parseWholeNumber(input.minutes, { label: 'Study minutes', min: 1, max: 720 });
  if (!date.ok) errors.date = date.error;
  if (!subject.ok) errors.subject = subject.error;
  if (!minutes.ok) errors.minutes = minutes.error;
  if (date.ok && subject.ok && minutes.ok)
    return { ok: true, value: { date: date.value, subject: subject.value, minutes: minutes.value } };
  return { ok: false, errors };
}

export interface BalanceInput {
  sleep: string;
  study: string;
  recovery: string;
}

export function validateBalance(
  input: BalanceInput,
): FormResult<{ sleepHours: number; studyHours: number; recoveryMin: number }, 'sleep' | 'study' | 'recovery'> {
  const errors: FieldErrors<'sleep' | 'study' | 'recovery'> = {};
  const sleep = parseDecimal(input.sleep, { label: 'Sleep hours', min: 0, max: 16, decimals: 1 });
  const study = parseDecimal(input.study, { label: 'Study hours', min: 0, max: 16, decimals: 1 });
  const recovery = parseWholeNumber(input.recovery, { label: 'Recovery minutes', min: 0, max: 600 });
  if (!sleep.ok) errors.sleep = sleep.error;
  if (!study.ok) errors.study = study.error;
  if (!recovery.ok) errors.recovery = recovery.error;
  if (sleep.ok && study.ok && recovery.ok)
    return { ok: true, value: { sleepHours: sleep.value, studyHours: study.value, recoveryMin: recovery.value } };
  return { ok: false, errors };
}

export interface CustomDishInput {
  name: string;
  serving: string;
  calories: string;
  protein: string;
  carbs: string;
  fat: string;
  veg: boolean | null;
  slot: string;
}

export type DishField = 'name' | 'serving' | 'calories' | 'protein' | 'carbs' | 'fat' | 'veg' | 'slot';

export function validateCustomDish(input: CustomDishInput): FormResult<
  {
    name: string;
    serving: string;
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
    veg: boolean;
    slot: MealSlot;
  },
  DishField
> {
  const errors: FieldErrors<DishField> = {};
  const name = cleanText(input.name, 100).replace(/\s+/g, ' ');
  if (name.length < 2) errors.name = 'Dish name must be at least 2 characters.';
  else if (name.length > 40) errors.name = 'Dish name must be 40 characters or fewer.';
  else if (!CUSTOM_ACTIVITY_RE.test(name)) errors.name = 'Dish name can use letters, numbers and basic punctuation only.';
  const serving = cleanText(input.serving, 100);
  if (serving.length < 1) errors.serving = 'Serving label is required (e.g. "1 bowl").';
  else if (serving.length > 30) errors.serving = 'Serving label must be 30 characters or fewer.';
  const calories = parseWholeNumber(input.calories, { label: 'Calories', min: 1, max: 3000 });
  const protein = parseDecimal(input.protein, { label: 'Protein (g)', min: 0, max: 300 });
  const carbs = parseDecimal(input.carbs, { label: 'Carbs (g)', min: 0, max: 500 });
  const fat = parseDecimal(input.fat, { label: 'Fat (g)', min: 0, max: 300 });
  if (!calories.ok) errors.calories = calories.error;
  if (!protein.ok) errors.protein = protein.error;
  if (!carbs.ok) errors.carbs = carbs.error;
  if (!fat.ok) errors.fat = fat.error;
  if (input.veg === null) errors.veg = 'Choose vegetarian or non-vegetarian.';
  if (!(MEAL_SLOTS as string[]).includes(input.slot)) errors.slot = 'Choose a meal slot.';
  if (calories.ok && protein.ok && carbs.ok && fat.ok) {
    // Macro energy sanity check: 4 kcal/g protein & carbs, 9 kcal/g fat.
    const macroKcal = protein.value * 4 + carbs.value * 4 + fat.value * 9;
    if (macroKcal > calories.value * 1.6 + 40)
      errors.calories = `Macros add up to ~${Math.round(macroKcal)} kcal — that's far more than ${calories.value} kcal. Double-check the numbers.`;
  }
  if (Object.keys(errors).length === 0 && calories.ok && protein.ok && carbs.ok && fat.ok) {
    return {
      ok: true,
      value: {
        name,
        serving,
        calories: calories.value,
        protein: protein.value,
        carbs: carbs.value,
        fat: fat.value,
        veg: input.veg as boolean,
        slot: input.slot as MealSlot,
      },
    };
  }
  return { ok: false, errors };
}

export interface ProfileInput {
  name: string;
  weeklyGoal: string;
  sleepTarget: string;
  studyTarget: string;
  recoveryTarget: string;
  weightKg: string;
  calorieGoal: string;
  climate: string;
}

export type ProfileField = keyof ProfileInput;

export interface ProfileValue {
  name: string;
  weeklyGoal: number;
  sleepTarget: number;
  studyTarget: number;
  recoveryTarget: number;
  weightKg: number;
  calorieGoal: number;
  climate: Climate;
}

export function validateProfile(input: ProfileInput): FormResult<ProfileValue, ProfileField> {
  const errors: FieldErrors<ProfileField> = {};
  const name = cleanText(input.name, 100).replace(/\s+/g, ' ');
  if (name.length < 1) errors.name = 'Name is required (a nickname is fine).';
  else if (name.length > 30) errors.name = 'Name must be 30 characters or fewer.';
  else if (!CUSTOM_ACTIVITY_RE.test(name)) errors.name = 'Name can use letters, numbers and basic punctuation only.';
  const weeklyGoal = validateWeeklyGoal(input.weeklyGoal);
  const sleepTarget = parseDecimal(input.sleepTarget, { label: 'Sleep target', min: 4, max: 12 });
  const studyTarget = parseDecimal(input.studyTarget, { label: 'Study target', min: 0.5, max: 16 });
  const recoveryTarget = parseWholeNumber(input.recoveryTarget, { label: 'Recovery target', min: 5, max: 240 });
  const weightKg = parseWholeNumber(input.weightKg, { label: 'Body weight (kg)', min: 25, max: 250 });
  const calorieGoal = parseWholeNumber(input.calorieGoal, { label: 'Calorie goal', min: 1000, max: 5000 });
  if (!weeklyGoal.ok) errors.weeklyGoal = weeklyGoal.error;
  if (!sleepTarget.ok) errors.sleepTarget = sleepTarget.error;
  if (!studyTarget.ok) errors.studyTarget = studyTarget.error;
  if (!recoveryTarget.ok) errors.recoveryTarget = recoveryTarget.error;
  if (!weightKg.ok) errors.weightKg = weightKg.error;
  if (!calorieGoal.ok) errors.calorieGoal = calorieGoal.error;
  if (!['temperate', 'warm', 'hot'].includes(input.climate)) errors.climate = 'Choose a climate level.';
  if (
    Object.keys(errors).length === 0 &&
    weeklyGoal.ok &&
    sleepTarget.ok &&
    studyTarget.ok &&
    recoveryTarget.ok &&
    weightKg.ok &&
    calorieGoal.ok
  ) {
    return {
      ok: true,
      value: {
        name,
        weeklyGoal: weeklyGoal.value,
        sleepTarget: sleepTarget.value,
        studyTarget: studyTarget.value,
        recoveryTarget: recoveryTarget.value,
        weightKg: weightKg.value,
        calorieGoal: calorieGoal.value,
        climate: input.climate as Climate,
      },
    };
  }
  return { ok: false, errors };
}
