/** Nutrition maths: serving scaling, day totals, search and workout-aware recovery picks. */
import type { Cuisine, Dish, FoodLog } from './types';

export const SERVING_OPTIONS = [0.5, 1, 1.5, 2] as const;

export function isValidServing(n: number): boolean {
  return (SERVING_OPTIONS as readonly number[]).includes(n);
}

const r1 = (n: number) => Math.round(n * 10) / 10;

export function scaleDish(dish: Pick<Dish, 'calories' | 'protein' | 'carbs' | 'fat'>, servings: number) {
  return {
    calories: Math.round(dish.calories * servings),
    protein: r1(dish.protein * servings),
    carbs: r1(dish.carbs * servings),
    fat: r1(dish.fat * servings),
  };
}

export interface DayNutrition {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  items: number;
}

export function dayNutrition(logs: readonly FoodLog[], date: string): DayNutrition {
  const day = logs.filter((l) => l.date === date);
  return {
    calories: Math.round(day.reduce((s, l) => s + l.calories, 0)),
    protein: r1(day.reduce((s, l) => s + l.protein, 0)),
    carbs: r1(day.reduce((s, l) => s + l.carbs, 0)),
    fat: r1(day.reduce((s, l) => s + l.fat, 0)),
    items: day.length,
  };
}

/**
 * Daily protein target (g): 1.0 g/kg baseline for active teens, +0.2 g/kg on
 * days with 30+ active minutes and +0.4 g/kg on days with 60+.
 */
export function proteinTargetG(weightKg: number, activeMinutes: number): number {
  const perKg = activeMinutes >= 60 ? 1.4 : activeMinutes >= 30 ? 1.2 : 1.0;
  return Math.round(weightKg * perKg);
}

export interface DishQuery {
  query: string;
  cuisine: Cuisine | 'All' | 'Homemade';
  vegOnly: boolean;
}

export function searchDishes(catalog: readonly Dish[], q: DishQuery): Dish[] {
  const needle = q.query.trim().toLowerCase();
  return catalog.filter((d) => {
    if (q.vegOnly && !d.veg) return false;
    if (q.cuisine !== 'All' && d.cuisine !== q.cuisine) return false;
    if (needle && !d.name.toLowerCase().includes(needle) && !d.cuisine.toLowerCase().includes(needle)) return false;
    return true;
  });
}

/** Grams of protein per 100 kcal. */
export function proteinDensity(d: Pick<Dish, 'protein' | 'calories'>): number {
  return d.calories > 0 ? (d.protein / d.calories) * 100 : 0;
}

export interface RecoveryContext {
  activeMinutes: number;
  proteinRemaining: number;
  vegOnly: boolean;
  limit?: number;
}

export interface RecoveryPlan {
  headline: string;
  reason: string;
  picks: Dish[];
}

/**
 * Workout-aware recovery suggestions. Ranks protein-dense dishes; after long
 * sessions it also rewards carbohydrate to refill glycogen, and it prefers
 * dishes that cover (but don't wildly exceed) the protein still needed today.
 */
export function recoveryPicks(catalog: readonly Dish[], ctx: RecoveryContext): RecoveryPlan {
  const limit = ctx.limit ?? 6;
  const remaining = Math.max(0, ctx.proteinRemaining);
  const bigSession = ctx.activeMinutes >= 45;
  const candidates = catalog.filter(
    (d) => (!ctx.vegOnly || d.veg) && d.protein >= 12 && d.calories <= 750 && d.calories >= 120,
  );
  const scored = candidates.map((d) => {
    const density = proteinDensity(d); // ~2–15
    const carbRatio = d.calories > 0 ? (d.carbs * 4) / d.calories : 0; // 0..1
    const coverage = remaining > 0 ? Math.min(d.protein, remaining) / remaining : 0.5;
    const score = density * 2 + coverage * 6 + (bigSession ? carbRatio * 8 : -carbRatio * 2);
    return { d, score };
  });
  scored.sort((a, b) => b.score - a.score || a.d.name.localeCompare(b.d.name));
  const picks = scored.slice(0, limit).map((s) => s.d);

  let headline: string;
  let reason: string;
  if (ctx.activeMinutes === 0) {
    headline = 'Rest-day fuel';
    reason = 'No workout logged yet today — lean, protein-dense picks keep recovery ticking without excess calories.';
  } else if (bigSession) {
    headline = 'Post-Workout Fast Recovery Picks';
    reason = `${ctx.activeMinutes} active minutes today — pair protein with carbs within ~2 hours to refuel and repair.`;
  } else {
    headline = 'Post-Workout Fast Recovery Picks';
    reason = `${ctx.activeMinutes} active minutes today — protein-dense picks help muscles recover.`;
  }
  if (remaining > 0) reason += ` You still need ~${Math.round(remaining)} g protein today.`;
  else reason += ' Protein target met — nice work!';
  return { headline, reason, picks };
}
