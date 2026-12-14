/**
 * Date-aware smart alerts derived purely from entries, today's date and the
 * weekly target. Re-computed on every render, so they change the moment the
 * underlying data does.
 */
import { formatShort } from './dates';
import { activitiesInWeek, breakdownByType, daysSinceLastActivity, lastActivityDate, weeklySummary } from './metrics';
import type { Activity } from './types';

export type AlertTone = 'danger' | 'warning' | 'info' | 'success';
export type AlertActionKind = 'log' | 'history' | 'goal' | 'timer';

export interface SmartAlert {
  id: 'inactivity' | 'pace' | 'energy';
  tone: AlertTone;
  title: string;
  message: string;
  detail?: string;
  action?: { label: string; kind: AlertActionKind; payload?: string };
}

export const INACTIVITY_MESSAGE = 'No activity logged for 3 days. Time to move!';

export function shortfallMessage(remaining: number): string {
  return `You're ${remaining} minute${remaining === 1 ? '' : 's'} short of this week's goal.`;
}

export function inactivityAlert(list: readonly Activity[], today: string): SmartAlert {
  const gap = daysSinceLastActivity(list, today);
  if (gap === null) {
    return {
      id: 'inactivity',
      tone: 'danger',
      title: 'Inactivity alert',
      message: INACTIVITY_MESSAGE,
      detail: "You haven't logged any activity yet — even a 10-minute walk counts.",
      action: { label: 'Log activity', kind: 'log' },
    };
  }
  if (gap >= 3) {
    const last = lastActivityDate(list, today)!;
    return {
      id: 'inactivity',
      tone: 'danger',
      title: 'Inactivity alert',
      message: INACTIVITY_MESSAGE,
      detail: `Your last session was ${gap} days ago (${formatShort(last)}). A quick walk or stretch resets the clock.`,
      action: { label: 'Log activity', kind: 'log' },
    };
  }
  const streak = weeklySummary(list, today, 1).streak;
  if (gap === 2) {
    return {
      id: 'inactivity',
      tone: 'warning',
      title: 'Move today to avoid a 3-day gap',
      message: "It's been 2 days since your last activity. Move today to avoid a 3-day gap.",
      detail: 'A 15-minute campus walk or desk-stretch break is enough to keep you on track.',
      action: { label: 'Start a 15-min walk', kind: 'timer', payload: 'walk15' },
    };
  }
  if (gap === 1) {
    return {
      id: 'inactivity',
      tone: 'info',
      title: 'Log today to build your streak',
      message:
        streak > 1
          ? `You moved yesterday — log something today to grow your ${streak}-day streak.`
          : 'You moved yesterday — log something today to start a streak.',
      action: { label: 'Log activity', kind: 'log' },
    };
  }
  const todayMinutes = list.filter((a) => a.date === today).reduce((s, a) => s + a.minutes, 0);
  return {
    id: 'inactivity',
    tone: 'success',
    title: streak >= 2 ? `${streak}-day streak — keep the momentum!` : 'Active Today',
    message:
      streak >= 2
        ? `You're active today with ${todayMinutes} min logged. That's ${streak} days in a row.`
        : `Active Today — ${todayMinutes} min logged. Come back tomorrow to start a streak.`,
  };
}

export function paceAlert(list: readonly Activity[], today: string, goal: number): SmartAlert {
  const s = weeklySummary(list, today, goal);
  if (s.goalMet) {
    const over = s.total - goal;
    return {
      id: 'pace',
      tone: 'success',
      title: "Weekly goal achieved!",
      message:
        over > 0
          ? `You've logged ${s.total} of ${goal} minutes this week — ${over} min over target.`
          : `You've hit exactly ${goal} minutes this week. Target achieved!`,
      detail: 'Keep moving to protect the goal as older days roll out of the 7-day window.',
    };
  }
  const remaining = s.remaining;
  const sessions30 = Math.ceil(remaining / 30);
  const perDay = Math.ceil(remaining / 7);
  return {
    id: 'pace',
    tone: s.progressPct < 50 ? 'warning' : 'info',
    title: 'Weekly target pace',
    message: shortfallMessage(remaining),
    detail:
      remaining <= 45
        ? `One ${remaining}-minute session today closes the gap.`
        : `That's about ${sessions30} × 30-min session${sessions30 === 1 ? '' : 's'}, or ~${perDay} min a day over the next 7 days.`,
    action: { label: 'Log activity', kind: 'log' },
  };
}

export function energyAlert(list: readonly Activity[], today: string): SmartAlert {
  const week = activitiesInWeek(list, today);
  if (week.length === 0) {
    return {
      id: 'energy',
      tone: 'info',
      title: 'Energy booster',
      message: 'Log a few sessions with an energy rating to discover which activity lifts you most.',
    };
  }
  const ranked = [...breakdownByType(week)].sort(
    (a, b) => b.avgEnergy - a.avgEnergy || b.sessions - a.sessions || b.minutes - a.minutes || a.type.localeCompare(b.type),
  );
  const best = ranked[0];
  const worst = ranked[ranked.length - 1];
  return {
    id: 'energy',
    tone: best.avgEnergy >= 4 ? 'success' : 'info',
    title: 'Energy booster',
    message: `${best.type} gave you the most energy this week — avg ${best.avgEnergy.toFixed(1)}/5 across ${best.sessions} session${best.sessions === 1 ? '' : 's'}.`,
    detail:
      ranked.length > 1 && worst.type !== best.type
        ? `${worst.type} averaged ${worst.avgEnergy.toFixed(1)}/5 — try ${best.type} before a long study block.`
        : `Try a ${best.type.toLowerCase()} session before a long study block.`,
    action: { label: `See ${best.type} history`, kind: 'history', payload: best.type },
  };
}

export function buildAlerts(list: readonly Activity[], today: string, goal: number): SmartAlert[] {
  return [inactivityAlert(list, today), paceAlert(list, today, goal), energyAlert(list, today)];
}
