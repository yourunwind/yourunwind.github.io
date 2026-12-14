/**
 * Pure local-calendar date helpers. All dates are ISO strings (YYYY-MM-DD)
 * in the user's local calendar. Arithmetic uses UTC internally so DST shifts
 * can never skip or duplicate a day.
 */

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

export interface DateParts {
  y: number;
  m: number;
  d: number;
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0');

export function isLeapYear(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

export function daysInMonth(y: number, m: number): number {
  return [31, isLeapYear(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] ?? 0;
}

/** Strictly parse YYYY-MM-DD. Returns null for malformed or impossible dates (e.g. Feb 30). */
export function parseISODate(value: string): DateParts | null {
  const match = ISO_RE.exec(value);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (m < 1 || m > 12) return null;
  if (d < 1 || d > daysInMonth(y, m)) return null;
  return { y, m, d };
}

export function isValidISODate(value: string): boolean {
  return parseISODate(value) !== null;
}

export function toISO(parts: DateParts): string {
  return `${pad(parts.y, 4)}-${pad(parts.m)}-${pad(parts.d)}`;
}

/** Local calendar date for a JS Date (defaults to now). */
export function todayISO(now: Date = new Date()): string {
  return toISO({ y: now.getFullYear(), m: now.getMonth() + 1, d: now.getDate() });
}

function toUTCms(iso: string): number {
  const p = parseISODate(iso);
  if (!p) throw new Error(`Invalid ISO date: ${iso}`);
  return Date.UTC(p.y, p.m - 1, p.d);
}

function fromUTCms(ms: number): string {
  const dt = new Date(ms);
  return toISO({ y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() });
}

export function addDays(iso: string, n: number): string {
  return fromUTCms(toUTCms(iso) + n * DAY_MS);
}

/** Whole days from `from` to `to` (positive when `to` is later). */
export function diffDays(from: string, to: string): number {
  return Math.round((toUTCms(to) - toUTCms(from)) / DAY_MS);
}

/** The `n` dates ending at `end` (inclusive), oldest first. */
export function lastNDays(end: string, n: number): string[] {
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(addDays(end, -i));
  return out;
}

/** "This week" = today plus the 6 preceding days. */
export function isInRollingWeek(date: string, today: string): boolean {
  if (!isValidISODate(date)) return false;
  const delta = diffDays(date, today);
  return delta >= 0 && delta <= 6;
}

export function isInRange(date: string, start: string | null, end: string | null): boolean {
  if (start && date < start) return false;
  if (end && date > end) return false;
  return true;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function weekdayIndex(iso: string): number {
  return new Date(toUTCms(iso)).getUTCDay();
}

export function weekdayShort(iso: string): string {
  return WEEKDAYS[weekdayIndex(iso)];
}

export function weekdayLong(iso: string): string {
  return WEEKDAYS_LONG[weekdayIndex(iso)];
}

/** "Mon, 14 Dec" */
export function formatShort(iso: string): string {
  const p = parseISODate(iso);
  if (!p) return iso;
  return `${weekdayShort(iso)}, ${p.d} ${MONTHS[p.m - 1]}`;
}

/** "Monday, 14 December 2026" */
export function formatLong(iso: string): string {
  const p = parseISODate(iso);
  if (!p) return iso;
  return `${weekdayLong(iso)}, ${p.d} ${MONTHS_LONG[p.m - 1]} ${p.y}`;
}

/** "14 Dec" */
export function formatDayMonth(iso: string): string {
  const p = parseISODate(iso);
  if (!p) return iso;
  return `${p.d} ${MONTHS[p.m - 1]}`;
}

/** Human relative label: Today / Yesterday / N days ago / formatted date. */
export function relativeLabel(iso: string, today: string): string {
  const delta = diffDays(iso, today);
  if (delta === 0) return 'Today';
  if (delta === 1) return 'Yesterday';
  if (delta > 1 && delta < 7) return `${delta} days ago`;
  return formatShort(iso);
}

export function monthName(m: number): string {
  return MONTHS_LONG[m - 1] ?? '';
}
