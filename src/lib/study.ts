/** Study Zone maths: modes, timer arithmetic, summaries and balance sync. */
import { isInRollingWeek, lastNDays } from './dates';
import type { DayBalance, MoveTimerState, StudyMode, StudySession, StudyTimerState } from './types';

export interface ModeSpec {
  label: string;
  focusMin: number;
  breakMin: number;
  blurb: string;
}

export const STUDY_MODES: Record<StudyMode, ModeSpec> = {
  pomodoro: { label: 'Pomodoro', focusMin: 25, breakMin: 5, blurb: '25 min focus · 5 min break' },
  exam: { label: 'Exam Sprint', focusMin: 45, breakMin: 10, blurb: '45 min focus · 10 min break' },
  deep: { label: 'Deep Focus', focusMin: 50, breakMin: 10, blurb: '50 min focus · 10 min break' },
  custom: { label: 'Custom', focusMin: 30, breakMin: 5, blurb: 'Your own focus and break lengths' },
  stopwatch: { label: 'Stopwatch', focusMin: 0, breakMin: 0, blurb: 'Open-ended — log when done' },
};

type TimerLengths = Pick<StudyTimerState, 'mode' | 'customFocusMin' | 'customBreakMin'>;

/** Focus minutes for the timer's mode (custom mode uses the student's own length). */
export function focusMinFor(t: TimerLengths): number {
  return t.mode === 'custom' ? t.customFocusMin : STUDY_MODES[t.mode].focusMin;
}

/** Break minutes for the timer's mode; 0 means the custom timer has no break. */
export function breakMinFor(t: TimerLengths): number {
  return t.mode === 'custom' ? t.customBreakMin : STUDY_MODES[t.mode].breakMin;
}

export function modeBlurb(t: TimerLengths): string {
  if (t.mode !== 'custom') return STUDY_MODES[t.mode].blurb;
  const b = t.customBreakMin;
  return `${t.customFocusMin} min focus · ${b > 0 ? `${b} min break` : 'no break'}`;
}

export const DEFAULT_SUBJECTS = [
  'Math',
  'Physics',
  'Chemistry',
  'Biology',
  'English',
  'History',
  'Computer Science',
  'Languages',
  'Other',
];

/** Elapsed ms for a start/accumulate style timer at `now`. */
export function elapsedMs(t: Pick<StudyTimerState | MoveTimerState, 'running' | 'startedAt' | 'accumulatedMs'>, now: number): number {
  const live = t.running && t.startedAt !== null ? Math.max(0, now - t.startedAt) : 0;
  return t.accumulatedMs + live;
}

export function phaseDurationMs(t: TimerLengths, phase: 'focus' | 'break'): number {
  return (phase === 'focus' ? focusMinFor(t) : breakMinFor(t)) * 60_000;
}

/** Remaining ms in the current phase (Infinity for stopwatch). */
export function remainingMs(t: StudyTimerState, now: number): number {
  if (t.mode === 'stopwatch') return Number.POSITIVE_INFINITY;
  return Math.max(0, phaseDurationMs(t, t.phase) - elapsedMs(t, now));
}

export interface StudyAdvance {
  timer: StudyTimerState;
  /** Which phase just finished, if any. */
  completed: 'focus' | 'break' | null;
  /** Minutes to log when a focus block completes. */
  focusMinutes: number;
}

/**
 * Advance a running interval timer when its phase has run out. A finished focus
 * block rolls straight into its break (back-dated so time spent in a background
 * tab still counts); a finished break waits for the student to start again. A
 * custom timer with no break simply stops after its focus block.
 */
export function advanceStudyTimer(t: StudyTimerState, now: number): StudyAdvance {
  if (!t.running || t.mode === 'stopwatch' || remainingMs(t, now) > 0) return { timer: t, completed: null, focusMinutes: 0 };
  const overflow = elapsedMs(t, now) - phaseDurationMs(t, t.phase);
  if (t.phase === 'focus') {
    if (breakMinFor(t) === 0) {
      return {
        timer: { ...t, phase: 'focus', running: false, startedAt: null, accumulatedMs: 0, cycles: t.cycles + 1 },
        completed: 'focus',
        focusMinutes: focusMinFor(t),
      };
    }
    return {
      timer: { ...t, phase: 'break', running: true, startedAt: now - Math.max(0, overflow), accumulatedMs: 0 },
      completed: 'focus',
      focusMinutes: focusMinFor(t),
    };
  }
  return {
    timer: { ...t, phase: 'focus', running: false, startedAt: null, accumulatedMs: 0, cycles: t.cycles + 1 },
    completed: 'break',
    focusMinutes: 0,
  };
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function studyMinutesForDate(sessions: readonly StudySession[], date: string): number {
  return sessions.filter((s) => s.date === date).reduce((sum, s) => sum + s.minutes, 0);
}

export interface StudySummary {
  todayMinutes: number;
  todaySessions: number;
  weekMinutes: number;
  weekHours: number;
  avgDailyHours: number;
  bySubject: { subject: string; minutes: number }[];
  daily: { date: string; minutes: number }[];
}

export function studySummary(sessions: readonly StudySession[], today: string): StudySummary {
  const week = sessions.filter((s) => isInRollingWeek(s.date, today));
  const weekMinutes = week.reduce((sum, s) => sum + s.minutes, 0);
  const bySubjectMap = new Map<string, number>();
  for (const s of week) bySubjectMap.set(s.subject, (bySubjectMap.get(s.subject) ?? 0) + s.minutes);
  return {
    todayMinutes: studyMinutesForDate(sessions, today),
    todaySessions: sessions.filter((s) => s.date === today).length,
    weekMinutes,
    weekHours: Math.round((weekMinutes / 60) * 10) / 10,
    avgDailyHours: Math.round((weekMinutes / 60 / 7) * 10) / 10,
    bySubject: [...bySubjectMap.entries()]
      .map(([subject, minutes]) => ({ subject, minutes }))
      .sort((a, b) => b.minutes - a.minutes || a.subject.localeCompare(b.subject)),
    daily: lastNDays(today, 7).map((date) => ({ date, minutes: studyMinutesForDate(sessions, date) })),
  };
}

/**
 * Sync logged study minutes into the day's wellness balance. Study hours never
 * drop below what timed/manual sessions prove, but a manually entered higher
 * value is kept.
 */
export function syncStudyHours(
  existing: DayBalance | undefined,
  date: string,
  sessionMinutes: number,
): DayBalance {
  const fromSessions = Math.round((sessionMinutes / 60) * 10) / 10;
  const base: DayBalance = existing ?? { date, sleepHours: 0, studyHours: 0, recoveryMin: 0 };
  return { ...base, date, studyHours: Math.min(16, Math.max(base.studyHours, fromSessions)) };
}

export function effectiveStudyHours(balance: DayBalance | undefined, sessions: readonly StudySession[], date: string): number {
  const fromSessions = Math.round((studyMinutesForDate(sessions, date) / 60) * 10) / 10;
  return Math.max(balance?.studyHours ?? 0, fromSessions);
}
