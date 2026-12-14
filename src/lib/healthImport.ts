/**
 * Optional health-data import: parse workout CSV/JSON exports from phones and
 * watches into FitStreak activities with validation and duplicate prevention.
 */
import { parseCSV } from './csv';
import { uid, type IdFactory } from './ids';
import { cleanText, validateActivityName, validateDate, validateNotes } from './validation';
import type { Activity, Energy } from './types';

const NAME_MAP: [RegExp, string][] = [
  [/(walk|hik|trek|stroll)/, 'Walking'],
  [/(run|jog|treadmill|sprint)/, 'Running'],
  [/(cycl|bike|biking|spin)/, 'Cycling'],
  [/(swim|pool|aquatic)/, 'Swimming'],
  [/(yoga|pilates)/, 'Yoga'],
  [/(stretch|flexib|mobility|cool ?down)/, 'Stretching'],
  [/(danc|zumba|aerobic)/, 'Dance'],
  [/(strength|weight|gym|lift|hiit|crossfit|functional|core)/, 'Strength'],
  [
    /(football|soccer|basketball|cricket|badminton|tennis|volleyball|hockey|sport|rugby|kabaddi|table ?tennis|squash|frisbee|martial|boxing|skating)/,
    'Sports',
  ],
];

/** Map a free-form workout label (e.g. "HKWorkoutActivityTypeRunning", "Outdoor Walk") to an activity name. */
export function mapActivityName(raw: string): string | null {
  const cleaned = cleanText(raw, 120)
    .replace(/^HKWorkoutActivityType/i, '')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_]+/g, ' ')
    .trim();
  if (!cleaned) return null;
  const lower = cleaned.toLowerCase();
  for (const [re, name] of NAME_MAP) if (re.test(lower)) return name;
  const custom = validateActivityName('', cleaned.slice(0, 40));
  return custom.ok ? custom.value : null;
}

export function dedupeKey(a: Pick<Activity, 'date' | 'activity' | 'minutes'>): string {
  return `${a.date}|${a.activity.toLowerCase()}|${a.minutes}`;
}

function normalizeDate(raw: unknown): string {
  if (typeof raw !== 'string' && typeof raw !== 'number') return '';
  const s = String(raw).trim();
  const iso = /^(\d{4})[-/](\d{2})[-/](\d{2})/.exec(s);
  return iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : s;
}

function toNumber(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  if (typeof raw === 'string' && /^\s*\d+(\.\d+)?\s*$/.test(raw)) return Number(raw);
  return null;
}

interface RawRecord {
  date: unknown;
  type: unknown;
  minutes: unknown;
  seconds: unknown;
  energy: unknown;
  notes: unknown;
}

const ALIASES = {
  date: ['date', 'startdate', 'start_date', 'start', 'day', 'start time', 'starttime', 'creationdate'],
  type: ['activity', 'type', 'activitytype', 'activity_type', 'workout', 'workouttype', 'workoutactivitytype', 'name', 'sport'],
  minutes: ['minutes', 'duration', 'durationminutes', 'duration_min', 'duration (min)', 'active minutes', 'activeminutes', 'mins'],
  seconds: ['durationseconds', 'duration_s', 'duration_sec', 'seconds', 'duration (s)'],
  energy: ['energy', 'energyafter', 'energy_after', 'rating', 'feeling'],
  notes: ['notes', 'note', 'comment', 'comments', 'description'],
} as const;

/** "Start Date", "start_date" and "startDate" all normalise to "startdate". */
const normKey = (k: string) => k.toLowerCase().replace(/[^a-z0-9]/g, '');

function pick(obj: Record<string, unknown>, keys: readonly string[]): unknown {
  const lowered = new Map(Object.keys(obj).map((k) => [normKey(k), k]));
  for (const k of keys) {
    const real = lowered.get(normKey(k));
    if (real !== undefined) return obj[real];
  }
  return undefined;
}

function toRaw(obj: Record<string, unknown>): RawRecord {
  return {
    date: pick(obj, ALIASES.date),
    type: pick(obj, ALIASES.type),
    minutes: pick(obj, ALIASES.minutes),
    seconds: pick(obj, ALIASES.seconds),
    energy: pick(obj, ALIASES.energy),
    notes: pick(obj, ALIASES.notes),
  };
}

export interface ImportIssue {
  row: number;
  reason: string;
}

export interface ImportResult {
  ok: true;
  added: Activity[];
  duplicates: number;
  invalid: ImportIssue[];
  defaultedEnergy: number;
  totalRows: number;
}

export type ImportOutcome = ImportResult | { ok: false; error: string };

export const MAX_IMPORT_ROWS = 2000;

function extractRecords(text: string): Record<string, unknown>[] | string {
  const trimmed = text.trim();
  if (trimmed === '') return 'The file is empty.';
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return "That JSON file couldn't be read — it isn't valid JSON.";
    }
    const arr = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object'
        ? ((parsed as Record<string, unknown>).workouts ??
          (parsed as Record<string, unknown>).activities ??
          (parsed as Record<string, unknown>).data)
        : null;
    if (!Array.isArray(arr)) return 'Expected a JSON array of workouts (or an object with a "workouts" array).';
    return arr.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object' && !Array.isArray(r));
  }
  const rows = parseCSV(trimmed);
  if (rows.length < 2) return 'The CSV needs a header row and at least one workout row.';
  const header = rows[0].map((h) => h.trim());
  return rows.slice(1).map((cells) => Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ''])));
}

export function parseHealthImport(
  text: string,
  existing: readonly Activity[],
  today: string,
  makeId: IdFactory = uid,
  now: number = Date.now(),
): ImportOutcome {
  const records = extractRecords(text);
  if (typeof records === 'string') return { ok: false, error: records };
  if (records.length > MAX_IMPORT_ROWS)
    return { ok: false, error: `Too many rows (${records.length}). Import at most ${MAX_IMPORT_ROWS} workouts at a time.` };

  const seen = new Set(existing.map(dedupeKey));
  const added: Activity[] = [];
  const invalid: ImportIssue[] = [];
  let duplicates = 0;
  let defaultedEnergy = 0;

  records.forEach((rec, idx) => {
    const row = idx + 1;
    const raw = toRaw(rec);
    const date = validateDate(normalizeDate(raw.date), today);
    if (!date.ok) return void invalid.push({ row, reason: date.error });
    const name = mapActivityName(typeof raw.type === 'string' ? raw.type : '');
    if (!name) return void invalid.push({ row, reason: 'Missing or unreadable activity type.' });
    let minutes = toNumber(raw.minutes);
    if (minutes === null) {
      const secs = toNumber(raw.seconds);
      if (secs !== null) minutes = secs / 60;
    }
    if (minutes === null) return void invalid.push({ row, reason: 'Missing or non-numeric duration.' });
    const rounded = Math.round(minutes);
    if (rounded < 1 || rounded > 1440)
      return void invalid.push({ row, reason: `Duration must be 1–1440 minutes (got ${minutes}).` });
    const e = toNumber(raw.energy);
    let energy: Energy = 3;
    if (e !== null && Number.isInteger(e) && e >= 1 && e <= 5) energy = e as Energy;
    else defaultedEnergy++;
    const notesRes = validateNotes(typeof raw.notes === 'string' ? raw.notes.slice(0, 140) : '');
    const activity: Activity = {
      id: makeId('act'),
      date: date.value,
      activity: name,
      minutes: rounded,
      energy,
      notes: notesRes.ok ? notesRes.value : '',
      createdAt: now + idx,
      source: 'import',
    };
    const key = dedupeKey(activity);
    if (seen.has(key)) {
      duplicates++;
      return;
    }
    seen.add(key);
    added.push(activity);
  });

  return { ok: true, added, duplicates, invalid, defaultedEnergy, totalRows: records.length };
}
