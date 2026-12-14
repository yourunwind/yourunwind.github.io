/** Nutrition maths: serving scaling, day totals, search and workout-aware recovery picks. */
import type { Cuisine, Diet, Dish, FoodLog } from './types';

/** Servings go from ½ to 4 in half steps. */
export const SERVING_MIN = 0.5;
export const SERVING_MAX = 4;
export const SERVING_STEP = 0.5;
export const SERVING_OPTIONS = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4] as const;

export function isValidServing(n: number): boolean {
  return (SERVING_OPTIONS as readonly number[]).includes(n);
}

/** "1.5" → "1½", "0.5" → "½", "2" → "2". */
export function formatServings(n: number): string {
  const whole = Math.floor(n);
  const frac = Math.round((n - whole) * 4) / 4;
  const glyph = frac === 0.25 ? '¼' : frac === 0.5 ? '½' : frac === 0.75 ? '¾' : '';
  if (!glyph) return String(Math.round(n));
  return whole === 0 ? glyph : `${whole}${glyph}`;
}

/** Parse a recipe quantity such as "200 g" or "300 ml". */
export function parseQty(qty: string): { value: number; unit: 'g' | 'ml' } | null {
  const m = /^(\d+(?:\.\d+)?)\s*(g|ml)$/.exec(qty.trim());
  return m ? { value: Number(m[1]), unit: m[2] as 'g' | 'ml' } : null;
}

/** "≈ 300 g" for `servings` portions of a dish whose one serving weighs `qty`. */
export function scaledQty(qty: string, servings: number): string {
  const p = parseQty(qty);
  if (!p) return qty;
  const v = p.value * servings;
  return `≈ ${v >= 50 ? Math.round(v / 5) * 5 : Math.round(v)} ${p.unit}`;
}

const FRACTIONS: Record<string, number> = { '¼': 0.25, '½': 0.5, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 };
const NUMBER_RE = /(\d+(?:\.\d+)?)?([¼½¾⅓⅔])?/g;

function formatAmount(v: number, metric: boolean): string {
  if (metric && v >= 20) return String(Math.round(v / 5) * 5);
  if (v >= 10) return String(Math.round(v));
  const quarters = Math.max(1, Math.round(v * 4));
  return formatServings(quarters / 4);
}

/**
 * Multiply every number in an ingredient amount by `factor`:
 * "1 clove + ½ tsp" ×2 → "2 clove + 1 tsp", "60 g" ×1.5 → "90 g".
 * Words-only amounts ("to taste", "for frying") are left alone.
 */
export function scaleAmount(amount: string, factor: number): string {
  if (factor === 1) return amount;
  return amount.replace(NUMBER_RE, (match, digits: string | undefined, frac: string | undefined, offset: number, whole: string) => {
    if (!match) return match;
    const v = (digits ? Number(digits) : 0) + (frac ? FRACTIONS[frac] : 0);
    const after = whole.slice(offset + match.length);
    const metric = /^\s*(g|ml|kg|l)\b/.test(after);
    return formatAmount(v * factor, metric);
  });
}

/** Re-scale a logged food entry to a new number of servings (macros scale linearly). */
export function rescaleLog(log: FoodLog, servings: number): FoodLog {
  const k = servings / log.servings;
  return {
    ...log,
    servings,
    calories: Math.round(log.calories * k),
    protein: r1(log.protein * k),
    carbs: r1(log.carbs * k),
    fat: r1(log.fat * k),
  };
}

export function matchesDiet(d: Pick<Dish, 'veg'>, diet: Diet): boolean {
  return diet === 'all' || (diet === 'veg' ? d.veg : !d.veg);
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
  diet: Diet;
}

export function searchDishes(catalog: readonly Dish[], q: DishQuery): Dish[] {
  const needle = q.query.trim().toLowerCase();
  return catalog.filter((d) => {
    if (!matchesDiet(d, q.diet)) return false;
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
  diet: Diet;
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
    (d) => matchesDiet(d, ctx.diet) && d.protein >= 12 && d.calories <= 750 && d.calories >= 120,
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
