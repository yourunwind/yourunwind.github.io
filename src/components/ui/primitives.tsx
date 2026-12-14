import { useEffect, useRef, useState, type ReactNode } from 'react';

/* ---------------- Field ---------------- */

interface FieldProps {
  id: string;
  label: ReactNode;
  error?: string;
  hint?: ReactNode;
  counter?: ReactNode;
  children: ReactNode;
  className?: string;
  as?: 'div' | 'fieldset';
}

export function Field({ id, label, error, hint, counter, children, className = '', as = 'div' }: FieldProps) {
  const Tag = as;
  return (
    <Tag className={`min-w-0 ${className}`}>
      <div className="mb-1.5 flex items-baseline justify-between gap-2">
        {as === 'fieldset' ? (
          <legend id={`${id}-label`} className="text-sm font-semibold text-ink">
            {label}
          </legend>
        ) : (
          <label htmlFor={id} className="text-sm font-semibold text-ink">
            {label}
          </label>
        )}
        {counter && <span className="tnum text-xs text-ink-3">{counter}</span>}
      </div>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-ink-3">
          {hint}
        </p>
      )}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </Tag>
  );
}

export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="animate-fade-in mt-1.5 flex items-start gap-1.5 text-[13px] font-medium text-danger-text">
      <svg width="14" height="14" viewBox="0 0 24 24" className="mt-[3px] shrink-0" aria-hidden="true">
        <circle cx="12" cy="12" r="10" fill="currentColor" opacity="0.15" />
        <path d="M12 7v6m0 3.5v.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
      <span>{children}</span>
    </p>
  );
}

/* ---------------- Ring ---------------- */

interface RingProps {
  value: number; // 0..1+ (capped visually at 1)
  size?: number;
  stroke?: number;
  color: string;
  track?: string;
  children?: ReactNode;
  label: string;
  className?: string;
}

export function Ring({ value, size = 120, stroke = 12, color, track, children, label, className = '' }: RingProps) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  const [drawn, setDrawn] = useState(0);
  useEffect(() => {
    const id = window.requestAnimationFrame(() => setDrawn(clamped));
    return () => window.cancelAnimationFrame(id);
  }, [clamped]);
  return (
    <div
      className={`relative inline-grid shrink-0 place-items-center ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={label}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={track ?? `color-mix(in srgb, ${color} 16%, transparent)`}
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - drawn)}
          style={{ transition: 'stroke-dashoffset 900ms cubic-bezier(0.16, 1, 0.3, 1)' }}
          opacity={drawn <= 0.001 ? 0 : 1}
        />
      </svg>
      {children && <div className="absolute inset-0 grid place-items-center text-center">{children}</div>}
    </div>
  );
}

/* ---------------- Progress bar ---------------- */

interface ProgressProps {
  value: number; // percent 0..100
  color?: string;
  height?: number;
  label: string;
  className?: string;
  marker?: number; // percent position for a reference tick
}

export function ProgressBar({ value, color = 'var(--accent)', height = 12, label, className = '', marker }: ProgressProps) {
  const pct = Math.max(0, Math.min(100, value));
  const [drawn, setDrawn] = useState(0);
  useEffect(() => {
    const id = window.requestAnimationFrame(() => setDrawn(pct));
    return () => window.cancelAnimationFrame(id);
  }, [pct]);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className={`relative w-full overflow-hidden rounded-full ${className}`}
      style={{ height, background: `color-mix(in srgb, ${color} 15%, var(--surface-2))` }}
    >
      <div
        className="h-full rounded-full"
        style={{
          width: `${drawn}%`,
          background: color === 'var(--accent)' ? 'linear-gradient(90deg, var(--accent), var(--accent-2))' : color,
          transition: 'width 800ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      />
      {marker !== undefined && (
        <div className="absolute top-0 h-full w-0.5 bg-ink/40" style={{ left: `${Math.min(100, marker)}%` }} aria-hidden="true" />
      )}
    </div>
  );
}

/* ---------------- Segmented control ---------------- */

interface SegmentedProps<T extends string> {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
  label: string;
  className?: string;
  size?: 'sm' | 'md';
}

export function Segmented<T extends string>({ value, options, onChange, label, className = '', size = 'md' }: SegmentedProps<T>) {
  return (
    <div role="radiogroup" aria-label={label} className={`inline-flex max-w-full flex-wrap gap-1 rounded-2xl bg-surface-2 p-1 ${className}`}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={`flex-auto shrink-0 rounded-xl px-3 font-semibold whitespace-nowrap transition-all duration-200 ${size === 'sm' ? 'h-11 text-[13px] sm:h-8' : 'h-11 text-sm sm:h-9'} ${
              active ? 'bg-surface text-ink shadow-[0_1px_3px_rgb(0_0_0/0.12)]' : 'text-ink-3 hover:text-ink'
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------------- Animated number ---------------- */

const reduceMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function AnimatedNumber({ value, decimals = 0, className = '' }: { value: number; decimals?: number; className?: string }) {
  const [shown, setShown] = useState(value);
  const fromRef = useRef(value);
  useEffect(() => {
    const from = fromRef.current;
    if (from === value || reduceMotion()) {
      fromRef.current = value;
      const id = window.requestAnimationFrame(() => setShown(value));
      return () => window.cancelAnimationFrame(id);
    }
    const start = performance.now();
    const dur = 650;
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / dur);
      const eased = 1 - Math.pow(1 - k, 4);
      const v = from + (value - from) * eased;
      setShown(v);
      if (k < 1) raf = window.requestAnimationFrame(step);
      else fromRef.current = value;
    };
    raf = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(raf);
      fromRef.current = value;
    };
  }, [value]);
  return (
    <span className={`tnum ${className}`}>
      {shown.toLocaleString(undefined, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}
    </span>
  );
}

/* ---------------- Misc ---------------- */

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-[22px] border border-dashed border-line-strong px-6 py-10 text-center">
      <div className="grid h-14 w-14 place-items-center rounded-2xl bg-surface-2 text-ink-3">{icon}</div>
      <div>
        <p className="font-semibold text-ink">{title}</p>
        <p className="mx-auto mt-1 max-w-sm text-sm text-ink-3">{body}</p>
      </div>
      {action}
    </div>
  );
}

export function SectionTitle({ title, subtitle, action, id }: { title: string; subtitle?: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
      <div className="min-w-0">
        <h2 id={id} className="text-base font-bold tracking-tight text-ink sm:text-lg">
          {title}
        </h2>
        {subtitle && <p className="text-[13px] text-ink-3">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
      <div className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-[-0.03em] text-ink sm:text-[30px]">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-ink-3 sm:text-[15px]">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Toggle({ checked, onChange, label, id }: { checked: boolean; onChange: (v: boolean) => void; label: string; id?: string }) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 before:absolute before:-inset-x-1 before:-inset-y-2 before:content-[''] ${checked ? 'bg-accent' : 'bg-surface-3'}`}
    >
      <span
        className={`inline-block h-5 w-5 rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.3)] transition-transform duration-300 ease-[var(--ease-spring)] ${checked ? 'translate-x-6' : 'translate-x-1'}`}
      />
    </button>
  );
}
