import { useRef } from 'react';
import { CalendarDays } from 'lucide-react';
import { addDays } from '../lib/dates';
import { describedBy } from './ui/aria';

interface DateFieldProps {
  id: string;
  value: string;
  onChange: (v: string) => void;
  today: string;
  error?: string;
  quick?: boolean;
  min?: string;
  label?: string;
}

/**
 * Text date input (YYYY-MM-DD) so impossible dates like 2026-02-30 can be typed
 * and explained, plus a native calendar picker and quick-pick chips.
 */
export function DateField({ id, value, onChange, today, error, quick = true, min = '2000-01-01', label = 'Date' }: DateFieldProps) {
  const pickerRef = useRef<HTMLInputElement>(null);
  const openPicker = () => {
    const el = pickerRef.current;
    if (!el) return;
    try {
      el.showPicker();
    } catch {
      el.focus();
      el.click();
    }
  };
  const chips = [
    { label: 'Today', v: today },
    { label: 'Yesterday', v: addDays(today, -1) },
    { label: '2 days ago', v: addDays(today, -2) },
  ];
  return (
    <div>
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="YYYY-MM-DD"
          maxLength={10}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(id, error)}
          className="input tnum pr-12"
        />
        <button
          type="button"
          onClick={openPicker}
          className="absolute top-0 right-0 grid h-11 w-11 place-items-center rounded-r-xl text-ink-3 transition hover:text-ink"
          aria-label={`Open calendar to choose ${label.toLowerCase()}`}
        >
          <CalendarDays size={18} />
        </button>
        <input
          ref={pickerRef}
          type="date"
          tabIndex={-1}
          aria-hidden="true"
          min={min}
          max={today}
          value={/^\d{4}-\d{2}-\d{2}$/.test(value) ? value : ''}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          className="pointer-events-none absolute right-0 bottom-0 h-px w-px opacity-0"
        />
      </div>
      {quick && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {chips.map((c) => (
            <button
              key={c.label}
              type="button"
              className="chip min-h-11 px-3 text-[13px] sm:min-h-9"
              data-active={value === c.v}
              aria-pressed={value === c.v}
              onClick={() => onChange(c.v)}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
