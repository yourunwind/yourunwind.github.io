/**
 * AI Fitness Coach — shared by the browser and the Express server.
 * `buildCoachInput` condenses the student's real data into a small summary,
 * `offlineCoach` turns it into deterministic, practical tips when no AI key is
 * configured (or the network is unavailable).
 */
import { lastNDays } from './dates';
import { hydrationPct, waterGoalMl, waterTotalForDate } from './hydration';
import { activitiesInWeek, breakdownByType, daysSinceLastActivity, weeklySummary } from './metrics';
import { effectiveStudyHours } from './study';
import type { AppState } from './types';

export interface CoachInput {
  name: string;
  weeklyGoal: number;
  weekTotal: number;
  remaining: number;
  activeDays: number;
  streak: number;
  daysSinceLast: number | null;
  topActivity: string | null;
  topEnergyActivity: string | null;
  topEnergyAvg: number | null;
  avgEnergy: number | null;
  hydrationPct: number;
  avgSleep: number | null;
  sleepTarget: number;
  avgStudy: number | null;
  studyTarget: number;
}

export type CoachTag = 'move' | 'recover' | 'fuel' | 'focus' | 'hydrate' | 'celebrate';

export interface CoachTip {
  title: string;
  detail: string;
  tag: CoachTag;
}

export interface CoachReply {
  headline: string;
  tips: CoachTip[];
  source: 'ai' | 'offline';
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export function buildCoachInput(state: AppState, today: string): CoachInput {
  const { settings, activities } = state;
  const week = weeklySummary(activities, today, settings.weeklyGoal);
  const ranked = [...breakdownByType(activitiesInWeek(activities, today))].sort(
    (a, b) => b.avgEnergy - a.avgEnergy || b.sessions - a.sessions || a.type.localeCompare(b.type),
  );
  const todayMinutes = activities.filter((a) => a.date === today).reduce((s, a) => s + a.minutes, 0);
  const waterGoal = waterGoalMl(settings.weightKg, todayMinutes, settings.climate);
  const days = lastNDays(today, 7);
  const sleepVals = days.map((d) => state.balance[d]?.sleepHours).filter((v): v is number => typeof v === 'number' && v > 0);
  const studyVals = days.map((d) => effectiveStudyHours(state.balance[d], state.study, d)).filter((v) => v > 0);
  return {
    name: settings.name,
    weeklyGoal: settings.weeklyGoal,
    weekTotal: week.total,
    remaining: week.remaining,
    activeDays: week.activeDays,
    streak: week.streak,
    daysSinceLast: daysSinceLastActivity(activities, today),
    topActivity: week.byType[0]?.type ?? null,
    topEnergyActivity: ranked[0]?.type ?? null,
    topEnergyAvg: ranked[0]?.avgEnergy ?? null,
    avgEnergy: week.avgEnergy,
    hydrationPct: hydrationPct(waterTotalForDate(state.water, today), waterGoal),
    avgSleep: sleepVals.length ? r1(sleepVals.reduce((s, v) => s + v, 0) / sleepVals.length) : null,
    sleepTarget: settings.sleepTarget,
    avgStudy: studyVals.length ? r1(studyVals.reduce((s, v) => s + v, 0) / studyVals.length) : null,
    studyTarget: settings.studyTarget,
  };
}

const clampNum = (v: unknown, min: number, max: number, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
const nullableNum = (v: unknown, min: number, max: number): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : null;
const shortText = (v: unknown, max: number): string | null =>
  typeof v === 'string' && v.trim() ? v.replace(/[^\p{L}\p{N} '&/().,+-]/gu, '').trim().slice(0, max) || null : null;

/** Server-side guard: coerce an untrusted request body into a safe CoachInput. */
export function sanitizeCoachInput(raw: unknown): CoachInput | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  return {
    name: shortText(o.name, 30) ?? 'Student',
    weeklyGoal: clampNum(o.weeklyGoal, 10, 4200, 300),
    weekTotal: clampNum(o.weekTotal, 0, 10080, 0),
    remaining: clampNum(o.remaining, 0, 4200, 0),
    activeDays: clampNum(o.activeDays, 0, 7, 0),
    streak: clampNum(o.streak, 0, 3650, 0),
    daysSinceLast: nullableNum(o.daysSinceLast, 0, 36500),
    topActivity: shortText(o.topActivity, 40),
    topEnergyActivity: shortText(o.topEnergyActivity, 40),
    topEnergyAvg: nullableNum(o.topEnergyAvg, 1, 5),
    avgEnergy: nullableNum(o.avgEnergy, 1, 5),
    hydrationPct: clampNum(o.hydrationPct, 0, 500, 0),
    avgSleep: nullableNum(o.avgSleep, 0, 16),
    sleepTarget: clampNum(o.sleepTarget, 4, 12, 8),
    avgStudy: nullableNum(o.avgStudy, 0, 16),
    studyTarget: clampNum(o.studyTarget, 0.5, 16, 4),
  };
}

/** Deterministic rule-based coaching: always 3–4 tips grounded in the student's numbers. */
export function offlineCoach(i: CoachInput): CoachReply {
  const tips: CoachTip[] = [];
  const first = i.name.split(' ')[0] || 'there';

  // 1. Movement / consistency
  if (i.daysSinceLast === null) {
    tips.push({
      tag: 'move',
      title: 'Start with a 10-minute win',
      detail: 'Log a short walk between classes today — small, easy sessions build the habit faster than one big workout.',
    });
  } else if (i.daysSinceLast >= 3) {
    tips.push({
      tag: 'move',
      title: `Break the ${i.daysSinceLast}-day gap today`,
      detail: `Do a 15-minute ${i.topEnergyActivity?.toLowerCase() ?? 'walk'} before you open your books. Getting moving again matters more than intensity.`,
    });
  } else if (i.remaining > 0) {
    const sessions = Math.max(1, Math.ceil(i.remaining / 30));
    tips.push({
      tag: 'move',
      title: `${i.remaining} min to your weekly goal`,
      detail: `Plan ${sessions} × 30-minute session${sessions === 1 ? '' : 's'} — slot them right after school or tuition so they don't compete with homework.`,
    });
  } else {
    tips.push({
      tag: 'celebrate',
      title: 'Weekly goal smashed',
      detail: `${i.weekTotal} of ${i.weeklyGoal} minutes done. Keep one easy recovery day and consider nudging your goal up by 10–15%.`,
    });
  }

  // 2. Energy insight
  if (i.topEnergyActivity && i.topEnergyAvg !== null) {
    tips.push({
      tag: 'focus',
      title: `Use ${i.topEnergyActivity} as a study primer`,
      detail: `It's your best energy booster (avg ${i.topEnergyAvg.toFixed(1)}/5). A short session before a long revision block can sharpen focus.`,
    });
  } else if (i.activeDays < 3) {
    tips.push({
      tag: 'move',
      title: 'Aim for 3 active days',
      detail: `You've been active on ${i.activeDays} of the last 7 days. Spreading movement across more days beats cramming it into one.`,
    });
  }

  // 3. Sleep / recovery
  if (i.avgSleep !== null && i.avgSleep < i.sleepTarget - 0.5) {
    tips.push({
      tag: 'recover',
      title: 'Protect your sleep window',
      detail: `You're averaging ${i.avgSleep} h vs your ${i.sleepTarget} h target. Screens off 30 minutes earlier tonight — sleep is when muscles and memory consolidate.`,
    });
  } else if (i.avgStudy !== null && i.avgStudy > i.studyTarget + 1) {
    tips.push({
      tag: 'focus',
      title: 'Balance long study days with movement',
      detail: `Study averages ${i.avgStudy} h/day. Add a 5-minute desk stretch every 45–50 minutes to reset posture and attention.`,
    });
  } else {
    tips.push({
      tag: 'recover',
      title: 'Build in a stretch break',
      detail: 'After each focus block, stand up for a 5-minute desk stretch — it counts as a sedentary break and eases neck and back tension.',
    });
  }

  // 4. Hydration
  if (i.hydrationPct < 60) {
    tips.push({
      tag: 'hydrate',
      title: 'Top up your water',
      detail: `You're at ${i.hydrationPct}% of today's water goal. Keep a bottle on your desk and finish a glass at every class change.`,
    });
  } else if (tips.length < 4) {
    tips.push({
      tag: 'fuel',
      title: 'Refuel with protein after training',
      detail: 'Within ~2 hours of a session, pick a protein-rich meal (paneer, dal, eggs, chicken or tofu) from the Recovery Picks list.',
    });
  }

  let headline: string;
  if (i.daysSinceLast === null) headline = `Hi ${first}! Let's log your first session.`;
  else if (i.daysSinceLast >= 3) headline = `${first}, it's time to get moving again.`;
  else if (i.remaining === 0) headline = `Brilliant week, ${first} — goal achieved!`;
  else if (i.streak >= 3) headline = `${i.streak}-day streak, ${first}! Keep it rolling.`;
  else headline = `${first}, you're ${Math.round((i.weekTotal / Math.max(1, i.weeklyGoal)) * 100)}% of the way to this week's goal.`;

  return { headline, tips: tips.slice(0, 4), source: 'offline' };
}
