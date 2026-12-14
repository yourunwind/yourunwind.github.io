/**
 * Background "engines" that run app-wide regardless of the visible view:
 * the study interval timer (auto-logs finished focus blocks), the movement
 * timer's target alarm, and reminders.
 */
import { useEffect, useRef, type Dispatch } from 'react';
import type { Action } from '../state/reducer';
import type { ToastInput } from '../state/context';
import type { AppState, ReminderSettings, Settings } from '../lib/types';
import { advanceStudyTimer, breakMinFor, elapsedMs } from '../lib/study';
import { todayISO } from '../lib/dates';
import { uid } from '../lib/ids';
import { showNotification } from '../lib/browser';
import { ringAlarm, stopRingtone } from '../lib/sound';
import { nextSleepReminder, setReminderDue, type ReminderDue } from '../lib/reminderClock';

const PHASE_LOCK_KEY = 'fitstreak:phase-done';
const MOVE_LOCK_KEY = 'fitstreak:move-done';

/** Claim an event so two open tabs never handle (log, ring) the same one twice. */
function claim(key: string, id: string): boolean {
  try {
    if (localStorage.getItem(key) === id) return false;
    localStorage.setItem(key, id);
  } catch {
    /* storage unavailable — single tab assumed */
  }
  return true;
}

const stopAction = { actionLabel: 'Stop sound', onAction: stopRingtone };

export function useStudyEngine(state: AppState, dispatch: Dispatch<Action>, toast: (t: ToastInput) => void) {
  const ref = useRef(state);
  useEffect(() => {
    ref.current = state;
  }, [state]);

  const running = state.studyTimer.running && state.studyTimer.mode !== 'stopwatch';

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      const s = ref.current;
      const t = s.studyTimer;
      const adv = advanceStudyTimer(t, Date.now());
      if (!adv.completed) return;
      ref.current = { ...s, studyTimer: adv.timer };
      const owner = claim(PHASE_LOCK_KEY, `${t.phase}:${t.startedAt ?? 0}:${t.accumulatedMs}`);
      if (!owner) return;
      dispatch({ type: 'studyTimer/set', timer: adv.timer });
      ringAlarm(s.settings);
      const sound = s.settings.soundOn ? stopAction : {};
      if (adv.completed === 'focus') {
        dispatch({
          type: 'study/add',
          session: { id: uid('study'), date: todayISO(), subject: t.subject, minutes: adv.focusMinutes, mode: t.mode, createdAt: Date.now() },
        });
        const breakMin = breakMinFor(t);
        const msg =
          breakMin > 0
            ? `${adv.focusMinutes} min of ${t.subject} logged — take a ${breakMin}-minute break`
            : `${adv.focusMinutes} min of ${t.subject} logged — start the next block when you're ready`;
        if (document.hidden) showNotification('Focus block complete', msg);
        toast({ message: `${msg} 🎉`, tone: 'success', duration: 9000, ...sound });
      } else {
        const msg = 'Break over — ready for the next focus block?';
        if (document.hidden) showNotification('Break finished', msg);
        toast({ message: msg, tone: 'info', duration: 9000, ...sound });
      }
    };
    tick();
    const id = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [running, dispatch, toast]);
}

/** Rings once when a Movement Timer with a target reaches it. */
export function useMoveAlarmEngine(state: AppState, toast: (t: ToastInput) => void) {
  const ref = useRef(state);
  useEffect(() => {
    ref.current = state;
  }, [state]);

  const t = state.moveTimer;
  const armed = t.running && t.targetMin !== null;

  useEffect(() => {
    if (!armed) return;
    const tick = () => {
      const s = ref.current;
      const m = s.moveTimer;
      if (!m.running || m.targetMin === null || m.startedAt === null) return;
      const now = Date.now();
      const elapsed = elapsedMs(m, now);
      const target = m.targetMin * 60_000;
      // Ring only around the moment it crosses (within 5 min, to survive background-tab throttling).
      if (elapsed < target || elapsed - target > 5 * 60_000) return;
      const virtualStart = Math.round((now - elapsed) / 1000);
      if (!claim(MOVE_LOCK_KEY, `${m.label}:${m.targetMin}:${virtualStart}`)) return;
      ringAlarm(s.settings);
      const msg = `${m.label}: ${m.targetMin}-minute target reached — log it to keep your streak.`;
      if (document.hidden) showNotification('Movement target reached', msg);
      toast({ message: `${msg} 💪`, tone: 'success', duration: 9000, ...(s.settings.soundOn ? stopAction : {}) });
    };
    tick();
    const id = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [armed, toast]);
}

const REMINDER_COPY = {
  hydration: { title: 'Time for water 💧', body: 'Have a glass of water — then log it in Hydration.' },
  movement: { title: 'Move break 🚶', body: "You've been still a while. Stand up and move for 5 minutes." },
  posture: { title: 'Posture check 🧘', body: 'Shoulders down, back straight, screen at eye level.' },
  sleep: { title: 'Wind down 🌙', body: 'Bedtime in 30 minutes — screens off soon for better recovery.' },
};

function minutesOfDay(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function useReminderEngine(reminders: ReminderSettings, settings: Pick<Settings, 'soundOn' | 'ringtone'>, toast: (t: ToastInput) => void) {
  const last = useRef<Record<string, number>>({});
  const sleepDay = useRef<string | null>(null);
  const sound = useRef(settings);
  useEffect(() => {
    sound.current = settings;
  }, [settings]);

  useEffect(() => {
    const start = Date.now();
    // Restart interval clocks whenever settings change.
    last.current = { hydration: start, movement: start, posture: start };
    const any = reminders.hydration || reminders.movement || reminders.posture || reminders.sleep;
    const publish = () => {
      const due: ReminderDue = {};
      (['hydration', 'movement', 'posture'] as const).forEach((k) => {
        if (reminders[k]) due[k] = (last.current[k] ?? start) + reminders[`${k}EveryMin`] * 60_000;
      });
      if (reminders.sleep) {
        const now = new Date();
        due.sleep = nextSleepReminder(reminders.sleepAt, now, sleepDay.current === todayISO(now));
      }
      setReminderDue(due);
    };
    publish();
    if (!any) return;
    const fire = (key: keyof typeof REMINDER_COPY) => {
      const c = REMINDER_COPY[key];
      ringAlarm(sound.current, 1);
      if (!showNotification(c.title, c.body)) toast({ message: `${c.title} ${c.body}`, tone: 'info', duration: 8000 });
    };
    const check = () => {
      const now = Date.now();
      let changed = false;
      (['hydration', 'movement', 'posture'] as const).forEach((k) => {
        if (!reminders[k]) return;
        const every = reminders[`${k}EveryMin`] * 60_000;
        if (now - (last.current[k] ?? now) >= every) {
          last.current[k] = now;
          changed = true;
          fire(k);
        }
      });
      if (reminders.sleep) {
        const d = new Date();
        const mins = d.getHours() * 60 + d.getMinutes();
        const target = minutesOfDay(reminders.sleepAt) - 30;
        const day = todayISO(d);
        const due = target >= 0 ? mins >= target : mins >= target + 1440;
        if (due && sleepDay.current !== day && mins < (target >= 0 ? target : target + 1440) + 60) {
          sleepDay.current = day;
          changed = true;
          fire('sleep');
        }
      }
      if (changed) publish();
    };
    // Check every 5 s so the header countdown and the actual nudge line up.
    const id = window.setInterval(check, 5_000);
    return () => window.clearInterval(id);
  }, [reminders, toast]);
}
