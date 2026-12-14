/**
 * Background "engines" that run app-wide regardless of the visible view:
 * the study interval timer (auto-logs finished focus blocks) and reminders.
 */
import { useEffect, useRef, type Dispatch } from 'react';
import type { Action } from '../state/reducer';
import type { ToastInput } from '../state/context';
import type { AppState, ReminderSettings } from '../lib/types';
import { advanceStudyTimer, STUDY_MODES } from '../lib/study';
import { todayISO } from '../lib/dates';
import { uid } from '../lib/ids';
import { playChime, showNotification } from '../lib/browser';

const PHASE_LOCK_KEY = 'fitstreak:phase-done';

/** Claim a phase completion so two open tabs never log the same focus block twice. */
function claimPhase(id: string): boolean {
  try {
    if (localStorage.getItem(PHASE_LOCK_KEY) === id) return false;
    localStorage.setItem(PHASE_LOCK_KEY, id);
  } catch {
    /* storage unavailable — single tab assumed */
  }
  return true;
}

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
      const owner = claimPhase(`${t.phase}:${t.startedAt ?? 0}:${t.accumulatedMs}`);
      if (!owner) return;
      dispatch({ type: 'studyTimer/set', timer: adv.timer });
      if (s.settings.soundOn) playChime();
      if (adv.completed === 'focus') {
        dispatch({
          type: 'study/add',
          session: { id: uid('study'), date: todayISO(), subject: t.subject, minutes: adv.focusMinutes, mode: t.mode, createdAt: Date.now() },
        });
        const breakMin = STUDY_MODES[t.mode].breakMin;
        const msg = `${adv.focusMinutes} min of ${t.subject} logged — take a ${breakMin}-minute break`;
        if (document.hidden) showNotification('Focus block complete', msg);
        toast({ message: `${msg} 🎉`, tone: 'success', duration: 7000 });
      } else {
        const msg = 'Break over — ready for the next focus block?';
        if (document.hidden) showNotification('Break finished', msg);
        toast({ message: msg, tone: 'info', duration: 7000 });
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

export function useReminderEngine(reminders: ReminderSettings, toast: (t: ToastInput) => void) {
  const last = useRef<Record<string, number>>({});
  const sleepDay = useRef<string | null>(null);

  useEffect(() => {
    const start = Date.now();
    // Restart interval clocks whenever settings change.
    last.current = { hydration: start, movement: start, posture: start };
    const any = reminders.hydration || reminders.movement || reminders.posture || reminders.sleep;
    if (!any) return;
    const fire = (key: keyof typeof REMINDER_COPY) => {
      const c = REMINDER_COPY[key];
      if (!showNotification(c.title, c.body)) toast({ message: `${c.title} ${c.body}`, tone: 'info', duration: 8000 });
    };
    const check = () => {
      const now = Date.now();
      (['hydration', 'movement', 'posture'] as const).forEach((k) => {
        if (!reminders[k]) return;
        const every = reminders[`${k}EveryMin`] * 60_000;
        if (now - (last.current[k] ?? now) >= every) {
          last.current[k] = now;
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
          fire('sleep');
        }
      }
    };
    const id = window.setInterval(check, 30_000);
    return () => window.clearInterval(id);
  }, [reminders, toast]);
}
