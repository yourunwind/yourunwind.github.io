/** Milestones: progression tiers, community credits and unlockable badges. */
import { lastNDays } from './dates';
import { waterGoalMl, waterTotalForDate } from './hydration';
import { lifetimeStats, weeklySummary, currentStreak, round1 } from './metrics';
import type { AppState } from './types';

export interface Tier {
  name: string;
  minHours: number;
  color: string;
}

export const TIERS: Tier[] = [
  { name: 'Rookie', minHours: 0, color: '#94a3b8' },
  { name: 'Mover', minHours: 5, color: '#22c55e' },
  { name: 'Athlete', minHours: 15, color: '#0ea5e9' },
  { name: 'Champion', minHours: 40, color: '#a855f7' },
  { name: 'Legend', minHours: 100, color: '#f59e0b' },
];

export interface TierProgress {
  current: Tier;
  next: Tier | null;
  pctToNext: number;
  hoursToNext: number;
}

export function tierFor(hours: number): TierProgress {
  let idx = 0;
  for (let i = 0; i < TIERS.length; i++) if (hours >= TIERS[i].minHours) idx = i;
  const current = TIERS[idx];
  const next = TIERS[idx + 1] ?? null;
  if (!next) return { current, next, pctToNext: 100, hoursToNext: 0 };
  const span = next.minHours - current.minHours;
  return {
    current,
    next,
    pctToNext: Math.min(100, Math.round(((hours - current.minHours) / span) * 100)),
    hoursToNext: round1(Math.max(0, next.minHours - hours)),
  };
}

/** 1 credit per 30 active minutes; team sports earn a bonus credit per 30 minutes. */
export function communityCredits(state: Pick<AppState, 'activities' | 'breaksCompleted'>): number {
  const total = state.activities.reduce((s, a) => s + a.minutes, 0);
  const sports = state.activities.filter((a) => a.activity === 'Sports').reduce((s, a) => s + a.minutes, 0);
  return Math.floor(total / 30) + Math.floor(sports / 30) + Math.floor(state.breaksCompleted / 5);
}

export interface Badge {
  id: string;
  name: string;
  description: string;
  icon: 'footprints' | 'flame' | 'trophy' | 'clock' | 'compass' | 'coffee' | 'droplet' | 'brain' | 'zap' | 'target' | 'medal' | 'star';
  current: number;
  target: number;
  unlocked: boolean;
  pct: number;
}

function badge(b: Omit<Badge, 'unlocked' | 'pct'>): Badge {
  const current = Math.min(b.current, b.target);
  return { ...b, current, unlocked: b.current >= b.target, pct: Math.round((current / b.target) * 100) };
}

export function hydrationDaysMet(state: AppState, today: string, days = 30): number {
  return lastNDays(today, days).filter((d) => {
    const minutes = state.activities.filter((a) => a.date === d).reduce((s, a) => s + a.minutes, 0);
    const goal = waterGoalMl(state.settings.weightKg, minutes, state.settings.climate);
    const total = waterTotalForDate(state.water, d);
    return total > 0 && total >= goal;
  }).length;
}

export function computeBadges(state: AppState, today: string): Badge[] {
  const life = lifetimeStats(state.activities);
  const week = weeklySummary(state.activities, today, state.settings.weeklyGoal);
  const studyMinutes = state.study.reduce((s, x) => s + x.minutes, 0);
  return [
    badge({ id: 'first', name: 'First Step', description: 'Log your first activity', icon: 'footprints', current: life.sessions, target: 1 }),
    badge({ id: 'streak3', name: 'Hat-Trick', description: 'Reach a 3-day streak', icon: 'flame', current: Math.max(life.longestStreak, currentStreak(state.activities, today)), target: 3 }),
    badge({ id: 'streak7', name: 'Week Warrior', description: 'Reach a 7-day streak', icon: 'flame', current: life.longestStreak, target: 7 }),
    badge({ id: 'goal', name: 'Goal Getter', description: 'Hit your weekly minutes goal', icon: 'target', current: week.total, target: state.settings.weeklyGoal }),
    badge({ id: 'century', name: 'Century', description: 'Log 100 lifetime active minutes', icon: 'clock', current: life.totalMinutes, target: 100 }),
    badge({ id: 'tenhours', name: '10-Hour Club', description: 'Log 10 lifetime active hours', icon: 'medal', current: life.totalMinutes, target: 600 }),
    badge({ id: 'explorer', name: 'Explorer', description: 'Try 5 different activity types', icon: 'compass', current: life.distinctTypes, target: 5 }),
    badge({ id: 'breaks', name: 'Break Taker', description: 'Complete 5 sedentary breaks', icon: 'coffee', current: state.breaksCompleted, target: 5 }),
    badge({ id: 'hydro', name: 'Hydration Hero', description: 'Hit your water goal on 3 days', icon: 'droplet', current: hydrationDaysMet(state, today), target: 3 }),
    badge({ id: 'focus', name: 'Focus Master', description: 'Log 10 hours of study sessions', icon: 'brain', current: Math.floor(studyMinutes / 60), target: 10 }),
    badge({ id: 'charged', name: 'Fully Charged', description: 'Finish 5 sessions feeling Energized or Charged', icon: 'zap', current: life.highEnergySessions, target: 5 }),
    badge({ id: 'consistent', name: 'Consistency King', description: 'Be active 5 of the last 7 days', icon: 'star', current: week.activeDays, target: 5 }),
  ];
}
