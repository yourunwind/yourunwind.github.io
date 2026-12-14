import { useMemo, useState, type FormEvent } from 'react';
import { CheckCircle2, CupSoda, Droplet, Droplets, GlassWater, Milk, Plus, Sun, ThermometerSun, Trash2, UserRound } from 'lucide-react';
import { useApp, useUI } from '../state/context';
import { formatLong, lastNDays, weekdayShort } from '../lib/dates';
import { CLIMATE_LABELS, CUP_PRESETS, formatLitres, hydrationPct, waterGoalBreakdown, waterTotalForDate } from '../lib/hydration';
import { validateWaterMl } from '../lib/validation';
import { uid } from '../lib/ids';
import type { Climate, WaterLog } from '../lib/types';
import { DayStrip } from '../components/DayStrip';
import { Button } from '../components/ui/Button';
import { EmptyState, FieldError, PageHeader, Ring, Segmented, SectionTitle } from '../components/ui/primitives';
import { describedBy } from '../components/ui/aria';

const CUP_ICONS = [GlassWater, CupSoda, Milk, Droplets];

function activeMinutesOn(list: { date: string; minutes: number }[], date: string) {
  return list.filter((a) => a.date === date).reduce((s, a) => s + a.minutes, 0);
}

export function Hydration() {
  const { state, dispatch, today } = useApp();
  const { query, toast, navigate } = useUI();
  const days = useMemo(() => lastNDays(today, 7), [today]);
  const qDate = query.get('date');
  const [date, setDate] = useState(qDate && days.includes(qDate) ? qDate : today);
  const [custom, setCustom] = useState('');
  const [error, setError] = useState<string | null>(null);

  const s = state.settings;
  const breakdown = waterGoalBreakdown(s.weightKg, activeMinutesOn(state.activities, date), s.climate);
  const total = waterTotalForDate(state.water, date);
  const pct = hydrationPct(total, breakdown.total);
  const remaining = Math.max(0, breakdown.total - total);
  const logs = state.water.filter((w) => w.date === date).sort((a, b) => b.createdAt - a.createdAt);

  const week = useMemo(
    () =>
      days.map((d) => {
        const g = waterGoalBreakdown(s.weightKg, activeMinutesOn(state.activities, d), s.climate).total;
        const t = waterTotalForDate(state.water, d);
        return { date: d, total: t, goal: g, pct: hydrationPct(t, g) };
      }),
    [days, s.weightKg, s.climate, state.activities, state.water],
  );
  const daysMet = week.filter((w) => w.pct >= 100).length;
  const avg = Math.round(week.reduce((a, w) => a + w.total, 0) / 7);

  const add = (ml: number) => {
    const log: WaterLog = { id: uid('h2o'), date, ml, createdAt: Date.now() };
    const before = total;
    dispatch({ type: 'water/add', log });
    const after = before + ml;
    const reached = before < breakdown.total && after >= breakdown.total;
    toast({
      message: reached ? `Goal reached — ${formatLitres(after)} today! 💧` : `+${ml} ml · ${formatLitres(after)} of ${formatLitres(breakdown.total)}`,
      tone: 'success',
      actionLabel: 'Undo',
      onAction: () => dispatch({ type: 'water/remove', id: log.id }),
    });
  };

  const submitCustom = (e: FormEvent) => {
    e.preventDefault();
    const r = validateWaterMl(custom);
    if (!r.ok) {
      setError(r.error);
      document.getElementById('water-custom')?.focus();
      return;
    }
    setError(null);
    setCustom('');
    add(r.value);
  };

  const remove = (log: WaterLog) => {
    dispatch({ type: 'water/remove', id: log.id });
    toast({ message: `Removed ${log.ml} ml`, tone: 'info', actionLabel: 'Undo', duration: 6000, onAction: () => dispatch({ type: 'water/add', log }) });
  };

  const maxPct = Math.max(120, ...week.map((w) => w.pct));

  return (
    <div className="animate-fade-up">
      <PageHeader title="Hydration" subtitle="Personal goal = 35 ml × body weight + 10 ml × active minutes + climate bonus" />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <section className="card card-pad relative overflow-hidden" aria-labelledby="h2o-day">
          <div
            className="pointer-events-none absolute -top-28 -left-20 h-72 w-72 rounded-full opacity-70 blur-3xl"
            style={{ background: 'radial-gradient(circle, color-mix(in srgb, var(--water) 22%, transparent), transparent 70%)' }}
            aria-hidden="true"
          />
          <div className="relative mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="h2o-day" className="text-lg font-bold tracking-tight text-ink">
              {formatLong(date)}
            </h2>
            <p className="tnum text-[13px] text-ink-3">
              {daysMet}/7 days on target · avg {formatLitres(avg)}
            </p>
          </div>
          <div className="relative">
            <DayStrip today={today} value={date} onChange={setDate} progress={(d) => (week.find((w) => w.date === d)?.pct ?? 0) / 100} label="Choose a day" />
          </div>

          <div className="relative mt-6 flex flex-col items-center gap-6 sm:flex-row sm:items-center">
            <Ring value={pct / 100} size={184} stroke={16} color="var(--water)" label={`Hydration ${pct}% — ${total} of ${breakdown.total} ml`}>
              <span>
                <Droplet size={20} className="mx-auto mb-0.5 text-water" aria-hidden="true" />
                <span className="tnum block text-[34px] leading-none font-extrabold tracking-tight text-ink">{pct}%</span>
                <span className="tnum mt-1 block text-xs font-medium text-ink-3">
                  {formatLitres(total)} / {formatLitres(breakdown.total)}
                </span>
              </span>
            </Ring>
            <div className="w-full min-w-0 flex-1">
              {pct >= 100 ? (
                <p className="flex items-center gap-2 rounded-2xl bg-success-soft px-3 py-2 text-sm font-semibold text-success-text">
                  <CheckCircle2 size={17} aria-hidden="true" /> Goal reached — great job staying hydrated!
                </p>
              ) : (
                <p className="text-sm text-ink-2">
                  <b className="tnum text-ink">{remaining} ml</b> to go — about <b className="tnum text-ink">{Math.ceil(remaining / 250)}</b> glass
                  {Math.ceil(remaining / 250) === 1 ? '' : 'es'}.
                </p>
              )}
              <div className="mt-3 grid grid-cols-2 gap-2">
                {CUP_PRESETS.map((c, i) => {
                  const Icon = CUP_ICONS[i] ?? Droplets;
                  return (
                    <button
                      key={c.ml}
                      type="button"
                      onClick={() => add(c.ml)}
                      className="group flex min-h-[56px] items-center gap-2.5 rounded-2xl border border-line bg-surface px-3 text-left transition-all hover:-translate-y-0.5 hover:border-[color-mix(in_srgb,var(--water)_45%,var(--line))] hover:shadow-[var(--shadow-card)] active:scale-[0.98]"
                    >
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--water)_14%,transparent)] text-water">
                        <Icon size={18} aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span className="tnum block text-sm font-bold text-ink">+{c.ml} ml</span>
                        <span className="block truncate text-[11.5px] text-ink-3">{c.label}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              <form onSubmit={submitCustom} noValidate className="mt-2.5">
                <label htmlFor="water-custom" className="mb-1.5 block text-sm font-semibold text-ink">
                  Custom amount
                </label>
                <div className="flex gap-2">
                  <div className="relative min-w-0 flex-1">
                    <input
                      id="water-custom"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      placeholder="50–3000"
                      value={custom}
                      onChange={(e) => {
                        setCustom(e.target.value);
                        if (error) setError(null);
                      }}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={describedBy('water-custom', error ?? undefined)}
                      className="input tnum pr-11"
                    />
                    <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-ink-3">ml</span>
                  </div>
                  <Button type="submit" variant="ink" icon={<Plus size={17} />}>
                    Add
                  </Button>
                </div>
                {error && <FieldError id="water-custom-error">{error}</FieldError>}
              </form>
            </div>
          </div>
        </section>

        <div className="grid min-w-0 gap-5">
          <section className="card card-pad" aria-labelledby="goal-breakdown">
            <SectionTitle id="goal-breakdown" title="How your goal is built" subtitle={`For ${date === today ? 'today' : formatLong(date)}`} />
            <ul className="space-y-2">
              {[
                { icon: <UserRound size={16} />, label: `Body weight · ${s.weightKg} kg × 35 ml`, value: breakdown.base },
                { icon: <Droplets size={16} />, label: `Activity · ${activeMinutesOn(state.activities, date)} min × 10 ml`, value: breakdown.activity },
                { icon: <ThermometerSun size={16} />, label: `Climate · ${CLIMATE_LABELS[s.climate].split(' ')[0]}`, value: breakdown.climate },
              ].map((r) => (
                <li key={r.label} className="flex items-center gap-3 rounded-2xl bg-surface-2 px-3 py-2.5">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-surface text-ink-2">{r.icon}</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-ink-2">{r.label}</span>
                  <span className="tnum text-sm font-bold text-ink">+{r.value} ml</span>
                </li>
              ))}
              <li className="flex items-center justify-between gap-3 border-t border-line px-1 pt-2.5">
                <span className="text-sm font-bold text-ink">Daily goal</span>
                <span className="tnum text-base font-extrabold text-ink">{formatLitres(breakdown.total)}</span>
              </li>
            </ul>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-3">
                <Sun size={14} aria-hidden="true" /> Climate
              </span>
              <Segmented<Climate>
                size="sm"
                label="Climate"
                value={s.climate}
                onChange={(climate) => {
                  dispatch({ type: 'settings/update', patch: { climate } });
                  toast({ message: `Climate set to ${CLIMATE_LABELS[climate]}`, tone: 'success', duration: 2500 });
                }}
                options={(['temperate', 'warm', 'hot'] as Climate[]).map((c) => ({ value: c, label: CLIMATE_LABELS[c].split(' ')[0] }))}
              />
              <Button variant="ghost" size="sm" onClick={() => navigate('/profile')}>
                Edit weight
              </Button>
            </div>
          </section>

          <section className="card card-pad" aria-labelledby="h2o-week">
            <SectionTitle id="h2o-week" title="Last 7 days" subtitle="% of each day's personal goal" />
            <div className="relative h-36" aria-hidden="true">
              <div className="absolute inset-x-0 border-t-[1.5px] border-dashed border-ink-3" style={{ bottom: `${(100 / maxPct) * 100}%` }}>
                <span className="absolute -top-5 right-0 rounded bg-surface px-1 text-[10.5px] font-semibold text-ink-2">Goal 100%</span>
              </div>
              <div className="absolute inset-0 grid grid-cols-7 items-end gap-2">
                {week.map((w) => (
                  <div key={w.date} className="group relative flex h-full items-end justify-center">
                    <div
                      className={`w-full max-w-6 rounded-t-[4px] transition-all duration-700 ${w.date === date ? 'opacity-100' : 'opacity-70 group-hover:opacity-100'}`}
                      style={{ height: `${Math.max(2, (Math.min(w.pct, maxPct) / maxPct) * 100)}%`, background: 'var(--water)' }}
                    />
                    <span className="tnum pointer-events-none absolute -top-1 left-1/2 z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-ink px-2 py-1 text-[11px] font-semibold whitespace-nowrap text-surface opacity-0 shadow-lg transition group-hover:opacity-100">
                      {formatLitres(w.total)} · {w.pct}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-1.5 grid grid-cols-7 gap-2 border-t border-line pt-1.5 text-center" aria-hidden="true">
              {week.map((w) => (
                <span key={w.date} className={`text-[11px] font-semibold ${w.date === date ? 'text-ink' : 'text-ink-3'}`}>
                  {w.date === today ? 'Today' : weekdayShort(w.date)}
                </span>
              ))}
            </div>
            <table className="sr-only">
              <caption>Water intake for the last 7 days</caption>
              <thead>
                <tr>
                  <th scope="col">Day</th>
                  <th scope="col">Intake (ml)</th>
                  <th scope="col">Goal (ml)</th>
                  <th scope="col">% of goal</th>
                </tr>
              </thead>
              <tbody>
                {week.map((w) => (
                  <tr key={w.date}>
                    <td>{w.date}</td>
                    <td>{w.total}</td>
                    <td>{w.goal}</td>
                    <td>{w.pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      </div>

      <section className="card card-pad mt-5" aria-labelledby="h2o-logs">
        <SectionTitle id="h2o-logs" title="Drinks logged" subtitle={`${logs.length} entr${logs.length === 1 ? 'y' : 'ies'} on ${formatLong(date)}`} />
        {logs.length === 0 ? (
          <EmptyState icon={<GlassWater size={22} />} title="No water logged" body="Tap a cup above — every glass counts." />
        ) : (
          <ul className="stagger grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {logs.map((l) => (
              <li key={l.id} className="flex items-center gap-3 rounded-2xl border border-line px-3 py-2">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--water)_14%,transparent)] text-water">
                  <Droplet size={17} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="tnum text-sm font-bold text-ink">{l.ml} ml</p>
                  <p className="tnum text-xs text-ink-3">{new Date(l.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                </div>
                <button
                  type="button"
                  onClick={() => remove(l)}
                  aria-label={`Remove ${l.ml} ml entry`}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-ink-3 transition hover:bg-danger-soft hover:text-danger-text sm:h-9 sm:w-9"
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
