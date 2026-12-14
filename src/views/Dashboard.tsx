import { useMemo, useState } from 'react';
import { ArrowRight, BarChart3, CalendarRange, Footprints, Plus, RefreshCw, Timer, TrendingUp } from 'lucide-react';
import { useApp, useUI } from '../state/context';
import { buildAlerts } from '../lib/alerts';
import { quoteFor } from '../lib/quotes';
import { fourWeekComparison, sortActivities, weeklySummary } from '../lib/metrics';
import { formatLong } from '../lib/dates';
import { MOVE_PRESETS } from '../lib/defaults';
import { FactStrip } from '../components/dashboard/FactStrip';
import { ReadinessHero } from '../components/dashboard/ReadinessHero';
import { WeekGoalCard } from '../components/dashboard/WeekGoalCard';
import { AlertCards } from '../components/dashboard/AlertCards';
import { CoachPanel } from '../components/dashboard/CoachPanel';
import { CadenceChart, TypeBreakdownChart, WeekCompareChart } from '../components/charts/Charts';
import { ActivityRow } from '../components/ActivityRow';
import { ActivityIcon } from '../components/ActivityIcon';
import { EmptyState, SectionTitle } from '../components/ui/primitives';
import { Button } from '../components/ui/Button';
import { useActivityActions } from '../hooks/useActivityActions';

const QUICK = [
  { activity: 'Walking', minutes: 20 },
  { activity: 'Cycling', minutes: 30 },
  { activity: 'Stretching', minutes: 10 },
  { activity: 'Sports', minutes: 45 },
  { activity: 'Yoga', minutes: 20 },
];

export function Dashboard() {
  const { state, today, dispatch } = useApp();
  const { openLog, navigate } = useUI();
  const { remove, edit } = useActivityActions();
  const goal = state.settings.weeklyGoal;

  const summary = useMemo(() => weeklySummary(state.activities, today, goal), [state.activities, today, goal]);
  const alerts = useMemo(() => buildAlerts(state.activities, today, goal), [state.activities, today, goal]);
  const weeks = useMemo(() => fourWeekComparison(state.activities, today), [state.activities, today]);
  const recent = useMemo(() => sortActivities(state.activities).slice(0, 5), [state.activities]);
  const firstName = state.settings.name.split(' ')[0];
  const thisWeek = weeks[weeks.length - 1];
  const [quoteShift, setQuoteShift] = useState(0);

  const startStretch = () => {
    const p = MOVE_PRESETS[0];
    if (!state.moveTimer.running && state.moveTimer.accumulatedMs === 0) {
      dispatch({
        type: 'moveTimer/set',
        timer: { running: true, startedAt: Date.now(), accumulatedMs: 0, label: p.label, activity: p.activity, targetMin: p.minutes, isBreak: p.isBreak },
      });
    }
    navigate('/timer');
  };

  return (
    <div className="animate-fade-up">
      <FactStrip today={today} />

      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="sr-only">Dashboard</h1>
          <p className="text-sm font-medium text-ink-3">
            {formatLong(today)} · {firstName}, today is the day that counts
          </p>
          <figure className="mt-1 flex max-w-3xl items-start gap-2">
            <blockquote key={quoteShift} className="animate-fade-in min-w-0">
              <p className="text-[22px] leading-[1.2] font-extrabold tracking-[-0.03em] text-balance text-ink sm:text-[28px]">
                <span className="text-accent-text" aria-hidden="true">
                  “
                </span>
                {quoteFor(today, quoteShift)}
                <span className="text-accent-text" aria-hidden="true">
                  ”
                </span>
              </p>
            </blockquote>
            <button
              type="button"
              onClick={() => setQuoteShift((n) => n + 1)}
              className="mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-xl text-ink-3 transition hover:bg-surface-2 hover:text-ink sm:h-9 sm:w-9"
              aria-label="Show another quote"
              title="Another one"
            >
              <RefreshCw size={17} aria-hidden="true" />
            </button>
          </figure>
        </div>
        <div className="hidden gap-2 sm:flex">
          <Button variant="secondary" icon={<Timer size={17} />} onClick={startStretch}>
            Stretch break
          </Button>
          <Button variant="primary" icon={<Plus size={18} strokeWidth={2.6} />} onClick={() => openLog()}>
            Log activity
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-5 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <ReadinessHero />
        <div className="flex flex-col gap-4 lg:gap-5">
          <WeekGoalCard s={summary} today={today} />
          <section className="card card-pad" aria-labelledby="quick-title">
            <SectionTitle id="quick-title" title="Quick log" subtitle="One tap pre-fills the form — you confirm the details." />
            <div className="flex flex-wrap gap-2">
              {QUICK.map((q) => (
                <button key={q.activity} type="button" className="chip" onClick={() => openLog({ activity: q.activity, minutes: q.minutes })}>
                  <ActivityIcon name={q.activity} size={16} />
                  <span>
                    {q.activity} <span className="tnum text-ink-3">{q.minutes}m</span>
                  </span>
                </button>
              ))}
              <button type="button" className="chip sm:hidden" onClick={startStretch}>
                <Timer size={16} /> Stretch break
              </button>
            </div>
          </section>
        </div>
      </div>

      <AlertCards alerts={alerts} />

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-5 xl:grid-cols-2">
        <section className="card card-pad" aria-labelledby="types-title">
          <SectionTitle
            id="types-title"
            title="Minutes by activity type"
            subtitle="Last 7 days · tap a row to see it in History"
            action={<BarChart3 size={18} className="text-ink-3" aria-hidden="true" />}
          />
          {summary.byType.length ? (
            <TypeBreakdownChart data={summary.byType} onSelect={(type) => navigate('/history', { type, range: '7' })} />
          ) : (
            <EmptyState
              icon={<Footprints size={24} />}
              title="No activity this week yet"
              body="Log a session and your breakdown appears here instantly."
              action={
                <Button variant="primary" size="sm" icon={<Plus size={16} />} onClick={() => openLog()}>
                  Log activity
                </Button>
              }
            />
          )}
        </section>
        <section className="card card-pad" aria-labelledby="cadence-title">
          <SectionTitle
            id="cadence-title"
            title="Last 7 days cadence"
            subtitle={`Daily active minutes vs the ${summary.dailyPace} min/day pace your goal implies`}
            action={<CalendarRange size={18} className="text-ink-3" aria-hidden="true" />}
          />
          <CadenceChart data={summary.daily} pace={summary.dailyPace} today={today} />
        </section>
      </div>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)] gap-4 lg:gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
        <section className="card card-pad" aria-labelledby="weeks-title">
          <SectionTitle
            id="weeks-title"
            title="4-week comparison"
            subtitle={
              thisWeek.delta === null
                ? 'Rolling 7-day windows'
                : thisWeek.delta >= 0
                  ? `Up ${thisWeek.delta} min vs last week${thisWeek.deltaPct !== null ? ` (+${thisWeek.deltaPct}%)` : ''}`
                  : `Down ${Math.abs(thisWeek.delta)} min vs last week${thisWeek.deltaPct !== null ? ` (${thisWeek.deltaPct}%)` : ''}`
            }
            action={<TrendingUp size={18} className="text-ink-3" aria-hidden="true" />}
          />
          <WeekCompareChart data={weeks} goal={goal} />
        </section>
        <CoachPanel />
      </div>

      <section className="card card-pad mt-5" aria-labelledby="recent-title">
        <SectionTitle
          id="recent-title"
          title="Recent activity"
          subtitle="Newest first"
          action={
            <Button variant="ghost" size="sm" iconRight={<ArrowRight size={16} />} onClick={() => navigate('/history')}>
              All history
            </Button>
          }
        />
        {recent.length ? (
          <div className="-mx-2 divide-y divide-line sm:-mx-3">
            {recent.map((a) => (
              <ActivityRow key={a.id} a={a} today={today} onEdit={edit} onDelete={remove} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<Footprints size={24} />}
            title="Nothing logged yet"
            body="Your sessions will appear here, newest first. Try a quick walk between classes!"
          />
        )}
      </section>
    </div>
  );
}
