/** Axis maths for the minute-based charts. Pure, so it is unit-tested. */

const STEPS = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 300, 360, 480, 600, 720];

export interface Scale {
  top: number;
  step: number;
  ticks: number[];
}

/**
 * A clean axis from 0 up to at least `maxValue`, with about `targetTicks`
 * steps of a "round" size in minutes (5, 10, 15 … 60, 90, 120 …).
 */
export function niceScale(maxValue: number, targetTicks = 4): Scale {
  const v = Math.max(1, Number.isFinite(maxValue) ? maxValue : 1);
  const raw = v / targetTicks;
  const step = STEPS.find((s) => s >= raw) ?? Math.ceil(raw / 60) * 60;
  const top = Math.max(step, Math.ceil(v / step) * step);
  const ticks: number[] = [];
  for (let t = 0; t <= top; t += step) ticks.push(t);
  return { top, step, ticks };
}

/** Tick label: minutes, or whole hours once the steps are an hour or more. */
export function formatTick(value: number, step: number): string {
  if (value === 0) return '0';
  return step >= 60 && value % 60 === 0 ? `${value / 60}h` : String(value);
}

export interface CadenceScale extends Scale {
  /** True when one day dwarfs the rest, so a zoomed view is worth offering. */
  hasOutlier: boolean;
}

/**
 * Scale for the 7-day cadence chart. "fit" fits every bar with ~15 % headroom
 * so value labels never hit the top; "zoom" fits typical days and the pace
 * line, and an outlier day is drawn clipped (its real value is still shown).
 */
export function cadenceScale(minutes: number[], pace: number, mode: 'fit' | 'zoom' = 'fit'): CadenceScale {
  const sorted = minutes.filter((m) => m > 0).sort((a, b) => b - a);
  const biggest = sorted[0] ?? 0;
  const typical = Math.max(sorted[1] ?? 0, pace, 20);
  const hasOutlier = biggest > typical * 2.5 && biggest - typical >= 60;
  const basis = mode === 'zoom' && hasOutlier ? typical : Math.max(biggest, pace, 20);
  return { ...niceScale(basis * 1.15), hasOutlier };
}
