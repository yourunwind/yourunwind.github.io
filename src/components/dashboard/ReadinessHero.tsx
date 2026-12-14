import { useState } from 'react';
import { BookOpen, ChevronRight, Droplets, Flame, Utensils } from 'lucide-react';
import { useApp, useUI } from '../../state/context';
import { formatLong, lastNDays, weekdayShort } from '../../lib/dates';
import { caloriesForDate, currentStreak, round1 } from '../../lib/metrics';
import { hydrationPct, waterGoalMl, waterTotalForDate, formatLitres } from '../../lib/hydration';
import { dayNutrition } from '../../lib/nutrition';
import { effectiveStudyHours } from '../../lib/study';
import { Ring } from '../ui/primitives';
import { ActivityIcon } from '../ActivityIcon';

function MiniVital({ value, color, label, display }: { value: number; color: string; label: string; display: string }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
      <Ring value={value} size={54} stroke={6} color={color} label={`${label}: ${display}`}>
        <span className="tnum text-[11.5px] leading-none font-bold text-ink">{display}</span>
      </Ring>
      <span className="truncate text-[11px] font-semibold text-ink-3">{label}</span>
    </div>
  );
}

export function ReadinessHero() {
  const { state, today } = useApp();
  const { navigate } = useUI();
  const [selected, setSelected] = useState(today);
  const days = lastNDays(today, 7);
  const date = days.includes(selected) ? selected : today;
  const s = state.settings;

  const dayActs = state.activities.filter((a) => a.date === date);
  const activeMin = dayActs.reduce((sum, a) => sum + a.minutes, 0);
  const dailyTarget = Math.max(1, Math.round(s.weeklyGoal / 7));
  const kcalBurned = caloriesForDate(state.activities, date, s.weightKg);
  const bal = state.balance[date];
  const sleep = bal?.sleepHours ?? 0;
  const recovery = bal?.recoveryMin ?? 0;
  const study = effectiveStudyHours(bal, state.study, date);
  const water = waterTotalForDate(state.water, date);
  const waterGoal = waterGoalMl(s.weightKg, activeMin, s.climate);
  const hyd = hydrationPct(water, waterGoal);
  const food = dayNutrition(state.food, date);
  const avgEnergy = dayActs.length ? round1(dayActs.reduce((sum, a) => sum + a.energy, 0) / dayActs.length) : null;
  const streak = currentStreak(state.activities, today);
  const top = [...dayActs].sort((a, b) => b.minutes - a.minutes)[0];
  const activeDates = new Set(state.activities.map((a) => a.date));

  const rings = [
    {
      key: 'sleep',
      label: 'Sleep',
      color: 'var(--sleep)',
      value: sleep / s.sleepTarget,
      main: sleep ? `${sleep}h` : '—',
      sub: `of ${s.sleepTarget}h`,
    },
    {
      key: 'recovery',
      label: 'Recovery',
      color: 'var(--recovery)',
      value: recovery / s.recoveryTarget,
      main: recovery ? `${recovery}m` : '—',
      sub: `of ${s.recoveryTarget}m`,
    },
    {
      key: 'effort',
      label: 'Effort',
      color: 'var(--effort)',
      value: activeMin / dailyTarget,
      main: `${activeMin}m`,
      sub: `~${kcalBurned} kcal`,
    },
  ];

  const highlights = [
    {
      key: 'move',
      icon: top ? <ActivityIcon name={top.activity} size={17} /> : <Flame size={17} />,
      title: top ? `${top.activity} · ${top.minutes} min` : 'No movement yet',
      body: top ? `${dayActs.length} session${dayActs.length === 1 ? '' : 's'} · ${activeMin} min total` : 'Tap to log an activity',
      onClick: () => navigate('/history', { start: date, end: date }),
    },
    {
      key: 'water',
      icon: <Droplets size={17} />,
      title: `${formatLitres(water)} of ${formatLitres(waterGoal)}`,
      body: hyd >= 100 ? 'Hydration goal reached' : `${Math.max(0, waterGoal - water)} ml to go`,
      onClick: () => navigate('/hydration', { date }),
    },
    {
      key: 'study',
      icon: <BookOpen size={17} />,
      title: `${study}h study`,
      body: study > s.studyTarget + 1 ? 'Long day — add a stretch break' : `Target ${s.studyTarget}h`,
      onClick: () => navigate('/study'),
    },
    {
      key: 'food',
      icon: <Utensils size={17} />,
      title: `${food.calories} kcal · ${food.protein}g protein`,
      body: `${food.items} item${food.items === 1 ? '' : 's'} logged`,
      onClick: () => navigate('/nutrition', { date }),
    },
  ];

  return (
    <section className="card card-pad relative overflow-hidden" aria-labelledby="readiness-title">
      <div
        className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full opacity-60 blur-3xl"
        style={{ background: 'radial-gradient(circle, color-mix(in srgb, var(--accent) 22%, transparent), transparent 70%)' }}
        aria-hidden="true"
      />
      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="readiness-title" className="text-lg font-bold tracking-tight text-ink">
            Daily readiness
          </h2>
          <p className="text-[13px] text-ink-3">{formatLong(date)}</p>
        </div>
        <span className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--flame)_14%,transparent)] px-3 text-[13px] font-bold text-ink">
          <Flame size={15} className="text-flame" aria-hidden="true" />
          <span className="tnum">{streak}-day streak</span>
        </span>
      </div>

      <div className="relative mt-4 grid grid-cols-7 gap-1" role="group" aria-label="Choose a day">
        {days.map((d) => {
          const active = d === date;
          return (
            <button
              key={d}
              type="button"
              aria-pressed={active}
              onClick={() => setSelected(d)}
              className={`flex h-14 flex-col items-center justify-center gap-0.5 rounded-2xl text-[11px] font-semibold transition-all duration-200 ${
                active ? 'bg-ink text-surface shadow-md' : 'text-ink-3 hover:bg-surface-2 hover:text-ink'
              }`}
            >
              <span>{d === today ? 'Today' : weekdayShort(d)}</span>
              <span className="tnum text-[15px] font-bold">{Number(d.slice(8))}</span>
              <span
                className={`h-1 w-1 rounded-full ${activeDates.has(d) ? (active ? 'bg-accent' : 'bg-accent-text') : 'bg-transparent'}`}
                aria-label={activeDates.has(d) ? 'active day' : undefined}
              />
            </button>
          );
        })}
      </div>

      <div key={date} className="animate-fade-in relative mt-5 grid grid-cols-3 gap-2">
        {rings.map((r) => (
          <div key={r.key} className="flex min-w-0 flex-col items-center gap-2">
            <Ring
              value={r.value}
              size={104}
              stroke={10}
              color={r.color}
              label={`${r.label}: ${r.main} ${r.sub}, ${Math.round(Math.min(1, r.value) * 100)}%`}
              className="max-[380px]:scale-90"
            >
              <span>
                <span className="tnum block text-lg leading-tight font-extrabold text-ink">{r.main}</span>
                <span className="tnum block text-[10.5px] font-medium text-ink-3">{r.sub}</span>
              </span>
            </Ring>
            <span className="flex items-center gap-1.5 text-[13px] font-semibold text-ink-2">
              <span className="h-2 w-2 rounded-full" style={{ background: r.color }} aria-hidden="true" />
              {r.label}
            </span>
          </div>
        ))}
      </div>

      <div className="relative mt-5 grid grid-cols-4 gap-2 rounded-2xl bg-surface-2 px-2 py-3">
        <MiniVital value={hyd / 100} color="var(--water)" label="Hydration" display={`${hyd}%`} />
        <MiniVital value={food.calories / s.calorieGoal} color="var(--effort)" label="Calories" display={food.calories >= 1000 ? `${round1(food.calories / 1000)}k` : `${food.calories}`} />
        <MiniVital value={study / s.studyTarget} color="var(--sleep)" label="Study" display={`${study}h`} />
        <MiniVital value={(avgEnergy ?? 0) / 5} color="var(--accent)" label="Energy" display={avgEnergy !== null ? `${avgEnergy}` : '—'} />
      </div>

      <div className="relative -mx-4 mt-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-1 scrollbar-none sm:-mx-5 sm:px-5 xl:mx-0 xl:grid xl:grid-cols-2 xl:overflow-visible xl:px-0">
        {highlights.map((h) => (
          <button
            key={h.key}
            type="button"
            onClick={h.onClick}
            className="group flex min-w-[210px] snap-start items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[var(--shadow-card)] xl:min-w-0"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface-2 text-ink-2">{h.icon}</span>
            <span className="min-w-0 flex-1">
              <span className="tnum block truncate text-[13.5px] font-semibold text-ink">{h.title}</span>
              <span className="block truncate text-xs text-ink-3">{h.body}</span>
            </span>
            <ChevronRight size={16} className="shrink-0 text-ink-3 transition group-hover:translate-x-0.5" aria-hidden="true" />
          </button>
        ))}
      </div>
    </section>
  );
}
