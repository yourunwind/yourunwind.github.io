import { lastNDays, weekdayShort } from '../lib/dates';

interface DayStripProps {
  today: string;
  value: string;
  onChange: (date: string) => void;
  /** Dates that get a small "has data" dot. */
  marked?: ReadonlySet<string>;
  /** Optional 0..1 progress per date, drawn as a thin meter under the number. */
  progress?: (date: string) => number;
  label?: string;
}

/** 7-day selector (last 7 days including today), shared by several views. */
export function DayStrip({ today, value, onChange, marked, progress, label = 'Choose a day' }: DayStripProps) {
  const days = lastNDays(today, 7);
  return (
    <div className="grid grid-cols-7 gap-1" role="group" aria-label={label}>
      {days.map((d) => {
        const active = d === value;
        const p = progress ? Math.max(0, Math.min(1, progress(d))) : null;
        return (
          <button
            key={d}
            type="button"
            aria-pressed={active}
            aria-label={`${d === today ? 'Today' : weekdayShort(d)} ${d}${p !== null ? `, ${Math.round(p * 100)}%` : ''}`}
            onClick={() => onChange(d)}
            className={`flex h-[60px] flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-semibold transition-all duration-200 ${
              active ? 'bg-ink text-surface shadow-md' : 'text-ink-3 hover:bg-surface-2 hover:text-ink'
            }`}
          >
            <span>{d === today ? 'Today' : weekdayShort(d)}</span>
            <span className="tnum text-[15px] font-bold">{Number(d.slice(8))}</span>
            {p !== null ? (
              <span className={`h-1 w-6 overflow-hidden rounded-full ${active ? 'bg-surface/25' : 'bg-surface-3'}`} aria-hidden="true">
                <span className="block h-full rounded-full bg-accent" style={{ width: `${p * 100}%` }} />
              </span>
            ) : (
              <span
                className={`h-1 w-1 rounded-full ${marked?.has(d) ? (active ? 'bg-accent' : 'bg-accent-text') : 'bg-transparent'}`}
                aria-hidden="true"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
