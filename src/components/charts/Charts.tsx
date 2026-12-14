import { useState } from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, ChevronRight, Zap } from 'lucide-react';
import { formatDayMonth, formatShort, weekdayShort } from '../../lib/dates';
import type { DayMinutes, TypeBreakdown, WeekBucket } from '../../lib/metrics';
import { cadenceScale, formatTick } from '../../lib/chartScale';
import { ActivityIcon } from '../ActivityIcon';
import { Segmented } from '../ui/primitives';

/** Round an axis maximum up to a clean number. */
function niceMax(v: number): number {
  const steps = [30, 60, 90, 120, 150, 180, 240, 300, 360, 480, 600, 900, 1200, 1500, 1800, 2400, 3000, 4200, 6000, 9000];
  return steps.find((s) => s >= v) ?? Math.ceil(v / 1000) * 1000;
}

/* ------------------------------------------------------------------ */
/* Minutes by activity type — horizontal bars, rows jump to History    */
/* ------------------------------------------------------------------ */

export function TypeBreakdownChart({ data, onSelect }: { data: TypeBreakdown[]; onSelect: (type: string) => void }) {
  const max = Math.max(1, ...data.map((d) => d.minutes));
  return (
    <div>
      <ul className="space-y-1" aria-label="Minutes by activity type, last 7 days">
        {data.map((d, i) => (
          <li key={d.type} className="animate-fade-up" style={{ animationDelay: `${i * 45}ms` }}>
            <button
              type="button"
              onClick={() => onSelect(d.type)}
              className="group grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-2xl px-2.5 py-2.5 text-left transition hover:bg-surface-2 sm:grid-cols-[150px_minmax(0,1fr)_auto]"
              aria-label={`${d.type}: ${d.minutes} minutes, ${d.sessions} sessions, average energy ${d.avgEnergy} of 5, ${d.pct}% of the week. Show in history.`}
            >
              <span className="flex min-w-0 items-center gap-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-surface-2 text-ink-2 transition group-hover:bg-surface">
                  <ActivityIcon name={d.type} size={16} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-ink">{d.type}</span>
                  <span className="tnum block truncate text-[11.5px] text-ink-3">
                    {d.sessions} session{d.sessions === 1 ? '' : 's'} · <Zap size={10} className="-mt-0.5 inline" aria-hidden="true" />
                    {d.avgEnergy.toFixed(1)} · {d.pct}%
                  </span>
                </span>
              </span>
              <span className="tnum text-right text-sm font-bold text-ink sm:order-last">
                {d.minutes}
                <span className="ml-0.5 text-xs font-medium text-ink-3">min</span>
                <ChevronRight size={14} className="-mr-1 ml-1 inline text-ink-3 opacity-0 transition group-hover:opacity-100" aria-hidden="true" />
              </span>
              <span className="col-span-2 h-2.5 overflow-hidden rounded-r-[4px] bg-surface-2 sm:col-span-1" aria-hidden="true">
                <span
                  className="block h-full rounded-r-[4px] transition-[width] duration-700 ease-[var(--ease-out-expo)]"
                  style={{
                    width: `${(d.minutes / max) * 100}%`,
                    background: 'linear-gradient(90deg, var(--accent), var(--accent-2))',
                  }}
                />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Last 7 days cadence — columns vs daily target pace                  */
/* ------------------------------------------------------------------ */

/** Height (as % of the plot) a clipped outlier bar is drawn to in zoom mode. */
const CLIP_PCT = 90;

export function CadenceChart({ data, pace, today }: { data: DayMinutes[]; pace: number; today: string }) {
  const [zoom, setZoom] = useState(false);
  const minutes = data.map((d) => d.minutes);
  const scale = cadenceScale(minutes, pace, zoom ? 'zoom' : 'fit');
  const { top, ticks, step } = scale;
  const zoomed = zoom && scale.hasOutlier;
  const pacePct = Math.min(100, (pace / top) * 100);
  const maxVal = Math.max(...minutes);
  return (
    <figure className="m-0">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-3">
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-accent" aria-hidden="true" /> Met pace
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-accent/45" aria-hidden="true" /> Below pace
          </span>
          <span className="flex items-center gap-1.5">
            <svg width="18" height="4" aria-hidden="true">
              <line x1="0" y1="2" x2="18" y2="2" stroke="var(--ink-3)" strokeWidth="1.5" strokeDasharray="5 3" />
            </svg>
            <span>
              Pace <b className="tnum font-semibold text-ink-2">{pace} min/day</b>
            </span>
          </span>
        </div>
        {scale.hasOutlier && (
          <Segmented<'fit' | 'zoom'>
            size="sm"
            label="Chart scale"
            value={zoom ? 'zoom' : 'fit'}
            onChange={(v) => setZoom(v === 'zoom')}
            options={[
              { value: 'fit', label: 'Fit all' },
              { value: 'zoom', label: 'Zoom in' },
            ]}
          />
        )}
      </div>
      <div className="relative flex h-[190px] gap-2 pl-9 sm:h-[210px]">
        {/* Y axis & gridlines — the scale grows with the biggest day, with headroom for its label */}
        {ticks.map((t) => (
          <div
            key={t}
            className={`pointer-events-none absolute right-0 left-9 border-t ${t === 0 ? 'border-line-strong' : 'border-grid'}`}
            style={{ bottom: `${(t / top) * 100}%` }}
            aria-hidden="true"
          >
            <span className="tnum absolute -top-2 -left-9 w-7 text-right text-[10.5px] text-ink-3">{formatTick(t, step)}</span>
          </div>
        ))}
        {/* Pace reference line */}
        <div
          className="pointer-events-none absolute right-0 left-9 z-10 border-t-[1.5px] border-dashed border-ink-3/80"
          style={{ bottom: `${pacePct}%` }}
          aria-hidden="true"
        />
        {data.map((d, i) => {
          const clipped = zoomed && d.minutes > top;
          const h = clipped ? CLIP_PCT : (d.minutes / top) * 100;
          const met = d.minutes >= pace && d.minutes > 0;
          const isToday = d.date === today;
          const showLabel = d.minutes > 0 && (isToday || d.minutes === maxVal || clipped);
          return (
            <div key={d.date} className="relative flex h-full flex-1 flex-col items-center justify-end">
              <button
                type="button"
                className="group relative flex h-full w-full cursor-default items-end justify-center outline-none"
                aria-label={`${formatShort(d.date)}: ${d.minutes} minutes across ${d.sessions} session${d.sessions === 1 ? '' : 's'}${met ? ', met daily pace' : ''}`}
              >
                <span
                  className={`pointer-events-none absolute z-20 -translate-y-2 rounded-lg bg-ink px-2 py-1 text-[11px] font-semibold whitespace-nowrap text-surface opacity-0 shadow-lg transition group-hover:-translate-y-3 group-hover:opacity-100 group-focus-visible:-translate-y-3 group-focus-visible:opacity-100 ${
                    i === 0 ? 'left-0' : i === data.length - 1 ? 'right-0' : ''
                  }`}
                  style={{ bottom: `${Math.max(h, 2)}%` }}
                  aria-hidden="true"
                >
                  <span className="tnum">{d.minutes} min</span> · {d.sessions} session{d.sessions === 1 ? '' : 's'}
                </span>
                {showLabel && (
                  <span
                    className="tnum pointer-events-none absolute z-10 text-[11px] font-bold text-ink transition-opacity group-hover:opacity-0"
                    style={{ bottom: `calc(${h}% + 4px)` }}
                    aria-hidden="true"
                  >
                    {d.minutes}
                  </span>
                )}
                <span
                  className={`relative block w-full max-w-[24px] rounded-t-[5px] transition-[height,opacity] duration-700 ease-[var(--ease-out-expo)] group-hover:brightness-110 ${met ? 'bg-accent' : 'bg-accent/45'}`}
                  style={{ height: `${d.minutes > 0 ? Math.max(h, 1.5) : 0}%`, transitionDelay: `${i * 40}ms` }}
                >
                  {clipped && (
                    // Axis-break marks: this bar is taller than the zoomed scale.
                    <span className="absolute inset-x-[-2px] top-[18%] flex flex-col gap-[3px]" aria-hidden="true">
                      <span className="block h-[3px] -skew-y-12 bg-surface" />
                      <span className="block h-[3px] -skew-y-12 bg-surface" />
                    </span>
                  )}
                </span>
              </button>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-2 pl-9" aria-hidden="true">
        {data.map((d) => (
          <span
            key={d.date}
            className={`flex-1 text-center text-[11px] font-semibold ${d.date === today ? 'text-ink' : 'text-ink-3'}`}
          >
            {d.date === today ? 'Today' : weekdayShort(d.date)}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>
          Active minutes per day for the last 7 days, daily target pace {pace} minutes. Axis 0 to {top} minutes{zoomed ? ', zoomed: bars above the axis are clipped' : ''}.
        </caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            <th scope="col">Minutes</th>
            <th scope="col">Sessions</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.date}>
              <th scope="row">{formatShort(d.date)}</th>
              <td>{d.minutes}</td>
              <td>{d.sessions}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/* ------------------------------------------------------------------ */
/* 4-week comparison — columns with week-over-week deltas              */
/* ------------------------------------------------------------------ */

function Delta({ delta, pct }: { delta: number | null; pct: number | null }) {
  if (delta === null) return <span className="text-[11px] text-ink-3">baseline</span>;
  const up = delta > 0;
  const flat = delta === 0;
  const Icon = flat ? ArrowRight : up ? ArrowUpRight : ArrowDownRight;
  const tone = flat ? 'text-ink-3' : up ? 'text-success-text' : 'text-danger-text';
  return (
    <span className={`tnum inline-flex items-center gap-0.5 text-[11.5px] font-bold ${tone}`}>
      <Icon size={13} strokeWidth={2.6} aria-hidden="true" />
      {up ? '+' : ''}
      {delta}m{pct !== null && <span className="hidden font-semibold opacity-80 sm:inline"> ({up ? '+' : ''}{pct}%)</span>}
    </span>
  );
}

export function WeekCompareChart({ data, goal }: { data: WeekBucket[]; goal: number }) {
  // ~15% headroom keeps the goal label and value caps inside the plot.
  const top = niceMax(Math.max(goal, ...data.map((d) => d.minutes), 30) * 1.15);
  const goalPct = Math.min(100, (goal / top) * 100);
  return (
    <figure className="m-0">
      <div className="relative mt-4 flex h-[170px] items-end gap-3 sm:gap-5">
        <div className="pointer-events-none absolute inset-x-0 bottom-0 border-t border-line-strong" aria-hidden="true" />
        <div
          className="pointer-events-none absolute inset-x-0 z-10 border-t-[1.5px] border-dashed border-ink-3/80"
          style={{ bottom: `${goalPct}%` }}
          aria-hidden="true"
        >
          <span className="tnum absolute -top-[22px] left-0 rounded-md bg-surface px-1.5 py-0.5 text-[10.5px] font-semibold text-ink-2">
            Goal {goal} min
          </span>
        </div>
        {data.map((w, i) => {
          const current = i === data.length - 1;
          const h = (w.minutes / top) * 100;
          return (
            <div key={w.start} className="relative flex h-full flex-1 flex-col items-center justify-end">
              <span className="tnum mb-1 text-xs font-bold text-ink">{w.minutes}</span>
              <span
                className="block w-full max-w-[44px] rounded-t-[6px] transition-[height] duration-700 ease-[var(--ease-out-expo)]"
                style={{
                  height: `${w.minutes > 0 ? Math.max(h, 1.5) : 0}%`,
                  background: current
                    ? 'linear-gradient(180deg, var(--accent-2), var(--accent))'
                    : 'color-mix(in srgb, var(--accent) 32%, var(--surface-2))',
                  transitionDelay: `${i * 60}ms`,
                }}
                title={`${w.label}: ${w.minutes} min (${formatDayMonth(w.start)} – ${formatDayMonth(w.end)})`}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-3 sm:gap-5">
        {data.map((w, i) => (
          <div key={w.start} className="flex min-w-0 flex-1 flex-col items-center text-center">
            <span className={`truncate text-[11.5px] font-semibold ${i === data.length - 1 ? 'text-ink' : 'text-ink-3'}`}>{w.label}</span>
            <span className="tnum hidden text-[10.5px] text-ink-3 sm:block">
              {formatDayMonth(w.start)}–{formatDayMonth(w.end)}
            </span>
            <Delta delta={w.delta} pct={w.deltaPct} />
          </div>
        ))}
      </div>
      <table className="sr-only">
        <caption>Active minutes for the last four rolling weeks with week-over-week change</caption>
        <thead>
          <tr>
            <th scope="col">Week</th>
            <th scope="col">Minutes</th>
            <th scope="col">Change</th>
          </tr>
        </thead>
        <tbody>
          {data.map((w) => (
            <tr key={w.start}>
              <th scope="row">
                {w.label} ({w.start} to {w.end})
              </th>
              <td>{w.minutes}</td>
              <td>{w.delta === null ? 'baseline' : `${w.delta} minutes${w.deltaPct !== null ? ` (${w.deltaPct}%)` : ''}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
