/** Personalised hydration maths. Pure functions only. */
import type { Climate, WaterLog } from './types';

export const ML_PER_KG = 35;
export const ML_PER_ACTIVE_MIN = 10;
export const CLIMATE_BONUS: Record<Climate, number> = { temperate: 0, warm: 300, hot: 600 };

export const CLIMATE_LABELS: Record<Climate, string> = {
  temperate: 'Temperate',
  warm: 'Warm (+300 ml)',
  hot: 'Hot (+600 ml)',
};

export interface WaterGoalBreakdown {
  base: number;
  activity: number;
  climate: number;
  total: number;
}

export function waterGoalBreakdown(weightKg: number, activeMinutes: number, climate: Climate): WaterGoalBreakdown {
  const base = Math.round(Math.max(0, weightKg) * ML_PER_KG);
  const activity = Math.round(Math.max(0, activeMinutes) * ML_PER_ACTIVE_MIN);
  const climateMl = CLIMATE_BONUS[climate] ?? 0;
  return { base, activity, climate: climateMl, total: base + activity + climateMl };
}

/** Daily goal (ml) = 35 ml × kg + 10 ml × active minutes + climate bonus. */
export function waterGoalMl(weightKg: number, activeMinutes: number, climate: Climate): number {
  return waterGoalBreakdown(weightKg, activeMinutes, climate).total;
}

export function waterTotalForDate(logs: readonly WaterLog[], date: string): number {
  return logs.filter((l) => l.date === date).reduce((s, l) => s + l.ml, 0);
}

export function hydrationPct(totalMl: number, goalMl: number): number {
  if (goalMl <= 0) return 0;
  return Math.round((totalMl / goalMl) * 100);
}

export const CUP_PRESETS = [
  { label: 'Glass', ml: 250 },
  { label: 'Bottle', ml: 500 },
  { label: 'Sports bottle', ml: 750 },
  { label: 'Big bottle', ml: 1000 },
] as const;

export function formatLitres(ml: number): string {
  return ml >= 1000 ? `${(ml / 1000).toFixed(ml % 1000 === 0 ? 0 : 1)} L` : `${ml} ml`;
}
