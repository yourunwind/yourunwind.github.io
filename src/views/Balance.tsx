import { useState, type FormEvent, type ReactNode } from 'react';
import { BookOpen, Check, HeartPulse, Moon, Save } from 'lucide-react';
import { useApp, useUI } from '../state/context';
import { formatShort, lastNDays, relativeLabel } from '../lib/dates';
import { round1 } from '../lib/metrics';
import { effectiveStudyHours, studyMinutesForDate } from '../lib/study';
import { validateBalance, type BalanceInput, type FieldErrors } from '../lib/validation';
import { Button } from '../components/ui/Button';
import { PageHeader, ProgressBar } from '../components/ui/primitives';
import { describedBy } from '../components/ui/aria';

type BField = 'sleep' | 'study' | 'recovery';

interface RowProps {
  date: string;
  today: string;
  initial: BalanceInput;
  minStudy: number;
  onSave: (v: { sleepHours: number; studyHours: number; recoveryMin: number }) => void;
}

function BalanceRow({ date, today, initial, minStudy, onSave }: RowProps) {
  const [input, setInput] = useState(initial);
  const [errors, setErrors] = useState<FieldErrors<BField>>({});
  const [saved, setSaved] = useState(false);
  const dirty = input.sleep !== initial.sleep || input.study !== initial.study || input.recovery !== initial.recovery;
  const id = `bal-${date}`;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const r = validateBalance(input);
    if (!r.ok) {
      setErrors(r.errors);
      const first = (['sleep', 'study', 'recovery'] as const).find((k) => r.errors[k]);
      document.getElementById(`${id}-${first}`)?.focus();
      return;
    }
    setErrors({});
    onSave(r.value);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  };

  const fields: { key: BField; label: string; unit: string; icon: ReactNode; mode: 'decimal' | 'numeric' }[] = [
    { key: 'sleep', label: 'Sleep', unit: 'h', icon: <Moon size={14} aria-hidden="true" />, mode: 'decimal' },
    { key: 'study', label: 'Study', unit: 'h', icon: <BookOpen size={14} aria-hidden="true" />, mode: 'decimal' },
    { key: 'recovery', label: 'Recovery', unit: 'min', icon: <HeartPulse size={14} aria-hidden="true" />, mode: 'numeric' },
  ];
  const errorList = Object.values(errors);

  return (
    <form onSubmit={submit} noValidate className="rounded-2xl border border-line bg-surface p-3 transition hover:border-line-strong sm:p-4" aria-label={`Balance for ${date}`}>
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        <div className="flex items-baseline justify-between gap-2 lg:w-36 lg:flex-col lg:items-start lg:gap-0 lg:pt-7">
          <p className="font-bold text-ink">{relativeLabel(date, today)}</p>
          <p className="tnum text-xs text-ink-3">{formatShort(date)}</p>
        </div>
        <div className="grid min-w-0 flex-1 grid-cols-3 gap-2 sm:gap-3">
          {fields.map((f) => (
            <div key={f.key} className="min-w-0">
              <label htmlFor={`${id}-${f.key}`} className="mb-1 flex items-center gap-1 text-xs font-semibold text-ink-2">
                {f.icon}
                {f.label}
              </label>
              <div className="relative">
                <input
                  id={`${id}-${f.key}`}
                  type="text"
                  inputMode={f.mode}
                  autoComplete="off"
                  value={input[f.key]}
                  onChange={(e) => {
                    const patch: Partial<BalanceInput> = {};
                    patch[f.key] = e.target.value;
                    setInput({ ...input, ...patch });
                    if (errors[f.key]) setErrors({ ...errors, [f.key]: undefined });
                  }}
                  aria-invalid={errors[f.key] ? true : undefined}
                  aria-describedby={describedBy(`${id}-${f.key}`, errors[f.key])}
                  className="input tnum pr-10 sm:pr-11"
                />
                <span className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-ink-3 sm:right-3">{f.unit}</span>
              </div>
              {f.key === 'study' && minStudy > 0 && <p className="tnum mt-1 truncate text-[11px] text-ink-3">≥ {minStudy}h from sessions</p>}
            </div>
          ))}
        </div>
        <div className="flex justify-end lg:pt-6">
          <Button type="submit" variant={saved ? 'soft' : dirty ? 'primary' : 'secondary'} size="md" icon={saved ? <Check size={16} /> : <Save size={16} />} disabled={!dirty && !saved} className="min-w-[96px]">
            {saved ? 'Saved' : 'Save'}
          </Button>
        </div>
      </div>
      {errorList.some(Boolean) && (
        <div role="alert" className="mt-2 space-y-0.5">
          {(['sleep', 'study', 'recovery'] as const).map((k) =>
            errors[k] ? (
              <p key={k} id={`${id}-${k}-error`} className="text-[13px] font-medium text-danger-text">
                {errors[k]}
              </p>
            ) : null,
          )}
        </div>
      )}
    </form>
  );
}

export function Balance() {
  const { state, dispatch, today } = useApp();
  const { toast } = useUI();
  const s = state.settings;
  const days = lastNDays(today, 7).reverse();

  const rows = days.map((date) => {
    const b = state.balance[date];
    const study = effectiveStudyHours(b, state.study, date);
    return { date, sleep: b?.sleepHours ?? 0, study, recovery: b?.recoveryMin ?? 0, logged: Boolean(b) };
  });
  const loggedDays = rows.filter((r) => r.logged || r.study > 0);
  const n = Math.max(1, loggedDays.length);
  const avg = {
    sleep: round1(loggedDays.reduce((a, r) => a + r.sleep, 0) / n),
    study: round1(loggedDays.reduce((a, r) => a + r.study, 0) / n),
    recovery: Math.round(loggedDays.reduce((a, r) => a + r.recovery, 0) / n),
  };

  const tiles = [
    { key: 'sleep', label: 'Avg sleep', value: `${avg.sleep}h`, target: `${s.sleepTarget}h`, pct: (avg.sleep / s.sleepTarget) * 100, color: 'var(--sleep)', icon: <Moon size={16} /> },
    { key: 'study', label: 'Avg study', value: `${avg.study}h`, target: `${s.studyTarget}h`, pct: (avg.study / s.studyTarget) * 100, color: 'var(--info)', icon: <BookOpen size={16} /> },
    { key: 'recovery', label: 'Avg recovery', value: `${avg.recovery}m`, target: `${s.recoveryTarget}m`, pct: (avg.recovery / s.recoveryTarget) * 100, color: 'var(--recovery)', icon: <HeartPulse size={16} /> },
  ];

  const tip =
    avg.sleep < s.sleepTarget - 1
      ? `You're averaging ${avg.sleep}h of sleep — about ${round1(s.sleepTarget - avg.sleep)}h under target. Try a fixed lights-out time this week.`
      : avg.study > s.studyTarget + 1.5
        ? 'Heavy study load — schedule 5-minute movement breaks every hour to protect focus and posture.'
        : avg.recovery < s.recoveryTarget / 2
          ? 'Recovery is low — a 15-minute stretch or walk on rest days speeds up muscle repair.'
          : 'Nicely balanced week — keep sleep, study and recovery steady.';

  return (
    <div className="animate-fade-up">
      <PageHeader title="Daily Balance" subtitle="Sleep, study and recovery for the last 7 days — these feed your readiness rings" />

      <div className="grid gap-3 sm:grid-cols-3">
        {tiles.map((t) => (
          <div key={t.key} className="card card-pad">
            <div className="flex items-center justify-between gap-2">
              <p className="eyebrow">{t.label}</p>
              <span className="grid h-8 w-8 place-items-center rounded-xl bg-surface-2 text-ink-2" aria-hidden="true">
                {t.icon}
              </span>
            </div>
            <p className="tnum mt-1 text-[28px] leading-none font-extrabold tracking-tight text-ink">
              {t.value}
              <span className="ml-1.5 text-sm font-semibold text-ink-3">/ {t.target}</span>
            </p>
            <ProgressBar value={t.pct} color={t.color} height={8} label={`${t.label} vs target`} className="mt-3" />
          </div>
        ))}
      </div>

      <p className="mt-4 rounded-2xl border border-line bg-surface-2/70 px-4 py-3 text-sm text-ink-2">{tip}</p>

      <section className="mt-5 space-y-2.5" aria-label="Edit the last 7 days">
        {rows.map((r) => {
          const initial: BalanceInput = { sleep: String(r.sleep), study: String(r.study), recovery: String(r.recovery) };
          const minStudy = round1(studyMinutesForDate(state.study, r.date) / 60);
          return (
            <BalanceRow
              key={`${r.date}:${initial.sleep}:${initial.study}:${initial.recovery}`}
              date={r.date}
              today={today}
              initial={initial}
              minStudy={minStudy}
              onSave={(v) => {
                dispatch({ type: 'balance/set', entry: { date: r.date, ...v, studyHours: Math.max(v.studyHours, minStudy) } });
                toast({
                  message: v.studyHours < minStudy ? `Saved — study kept at ${minStudy}h to match logged sessions` : `Saved balance for ${formatShort(r.date)}`,
                  tone: 'success',
                  duration: 2500,
                });
              }}
            />
          );
        })}
      </section>
    </div>
  );
}
