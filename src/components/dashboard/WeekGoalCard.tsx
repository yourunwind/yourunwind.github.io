import { Flame, Pencil, Target, Zap } from 'lucide-react';
import { useUI } from '../../state/context';
import type { WeeklySummary } from '../../lib/metrics';
import { weekdayShort } from '../../lib/dates';
import { AnimatedNumber, ProgressBar } from '../ui/primitives';
import { Button } from '../ui/Button';

export function WeekGoalCard({ s, today }: { s: WeeklySummary; today: string }) {
  const { openModal } = useUI();
  return (
    <section className="card card-pad flex flex-col" aria-labelledby="week-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="week-title" className="eyebrow">
            This week · last 7 days
          </h2>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-2 text-ink">
            <AnimatedNumber value={s.total} className="text-[44px] leading-none font-extrabold tracking-[-0.04em] sm:text-[52px]" />
            <span className="tnum text-base font-semibold text-ink-3">/ {s.goal} min</span>
          </p>
          <p className="mt-1 text-sm text-ink-3">Total active minutes</p>
        </div>
        <Button variant="secondary" size="sm" icon={<Pencil size={15} />} onClick={() => openModal('goal')} aria-label={`Edit weekly goal (currently ${s.goal} minutes)`}>
          Goal
        </Button>
      </div>

      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="flex items-center gap-1.5 font-semibold text-ink">
            <Target size={15} className="text-accent-text" aria-hidden="true" />
            <span className="tnum">{s.progressPct}%</span> of weekly goal
          </span>
          <span className="tnum font-semibold text-ink-2">
            {s.goalMet ? `+${s.total - s.goal} min over` : `${s.remaining} min to go`}
          </span>
        </div>
        <ProgressBar value={s.progressBarPct} height={14} label={`Weekly goal progress: ${s.progressPct}%`} />
      </div>

      <dl className="mt-5 grid grid-cols-3 gap-2">
        <div className="rounded-2xl bg-surface-2 p-3">
          <dt className="text-[11.5px] font-semibold text-ink-3">Active days</dt>
          <dd className="mt-1 text-xl font-extrabold text-ink">
            <span className="tnum">{s.activeDays}</span>
            <span className="text-sm font-semibold text-ink-3"> / 7</span>
          </dd>
          <div className="mt-2 flex gap-1" aria-hidden="true">
            {s.daily.map((d) => (
              <span
                key={d.date}
                title={`${d.date === today ? 'Today' : weekdayShort(d.date)}: ${d.minutes} min`}
                className={`h-1.5 flex-1 rounded-full ${d.minutes > 0 ? 'bg-accent' : 'bg-surface-3'}`}
              />
            ))}
          </div>
        </div>
        <div className="rounded-2xl bg-surface-2 p-3">
          <dt className="text-[11.5px] font-semibold text-ink-3">Streak</dt>
          <dd className="mt-1 flex items-baseline gap-1 text-xl font-extrabold text-ink">
            <span className="tnum">{s.streak}</span>
            <span className="text-sm font-semibold text-ink-3">day{s.streak === 1 ? '' : 's'}</span>
          </dd>
          <Flame size={16} className="mt-1.5 text-flame" aria-hidden="true" />
        </div>
        <div className="rounded-2xl bg-surface-2 p-3">
          <dt className="text-[11.5px] font-semibold text-ink-3">Avg energy</dt>
          <dd className="mt-1 flex items-baseline gap-1 text-xl font-extrabold text-ink">
            <span className="tnum">{s.avgEnergy !== null ? s.avgEnergy.toFixed(1) : '—'}</span>
            <span className="text-sm font-semibold text-ink-3">/ 5</span>
          </dd>
          <Zap size={16} className="mt-1.5 text-warning" aria-hidden="true" />
        </div>
      </dl>
      <p className="tnum mt-3 text-xs text-ink-3">
        {s.sessions} session{s.sessions === 1 ? '' : 's'} logged · daily pace target {s.dailyPace} min
      </p>
    </section>
  );
}
