import { useState } from 'react';
import { CheckCircle2, Coffee, Flag, Info, Pause, Play, RotateCcw, Timer } from 'lucide-react';
import { useApp, useUI } from '../state/context';
import { useNow } from '../hooks/useClock';
import { elapsedMs, formatClock } from '../lib/study';
import { CUSTOM_MOVE, DEFAULT_MOVE_TIMER, MOVE_PRESETS, movePresetTimer, type MovePreset } from '../lib/defaults';
import { PRESET_ACTIVITIES, type MoveTimerState } from '../lib/types';
import { ActivityIcon } from '../components/ActivityIcon';
import { Button } from '../components/ui/Button';
import { PageHeader, Ring, SectionTitle, Stepper } from '../components/ui/primitives';
import { SoundControls } from '../components/SoundControls';

export function MoveTimer() {
  const { state, dispatch, today } = useApp();
  const { openLog, toast } = useUI();
  const t = state.moveTimer;
  const now = useNow(t.running, 250);
  const [customMin, setCustomMin] = useState(30);
  const elapsed = elapsedMs(t, now);
  const pristine = !t.running && t.accumulatedMs === 0;
  const target = t.targetMin ? t.targetMin * 60_000 : null;
  const progress = target ? elapsed / target : (elapsed % 3_600_000) / 3_600_000;
  const reached = target !== null && elapsed >= target;
  const todayTimer = state.activities.filter((a) => a.date === today && a.source === 'timer');

  const set = (timer: MoveTimerState) => dispatch({ type: 'moveTimer/set', timer });
  const start = () => set({ ...t, running: true, startedAt: Date.now() });
  const pause = () => set({ ...t, running: false, startedAt: null, accumulatedMs: elapsedMs(t, Date.now()) });
  const reset = () => set({ ...DEFAULT_MOVE_TIMER });

  const startCustom = () => {
    if (!pristine) {
      toast({ message: 'Finish & log or reset the current timer first.', tone: 'warning' });
      return;
    }
    set({ running: true, startedAt: Date.now(), accumulatedMs: 0, label: `Custom ${customMin} min`, activity: t.activity, targetMin: customMin, isBreak: false });
    toast({ message: `${customMin}-minute ${t.activity.toLowerCase()} timer started`, tone: 'info', duration: 2500 });
  };

  const startPreset = (p: MovePreset) => {
    if (!pristine) {
      toast({ message: 'Finish & log or reset the current timer first.', tone: 'warning' });
      return;
    }
    set(movePresetTimer(p, Date.now()));
    toast({ message: `${p.label} started — ${p.minutes} min target`, tone: 'info', duration: 2500 });
  };

  const finish = () => {
    const ms = elapsedMs(t, Date.now());
    const minutes = Math.round(ms / 60_000);
    if (minutes < 1) {
      toast({ message: 'Less than a minute so far — keep moving a bit longer before logging.', tone: 'warning' });
      return;
    }
    if (t.running) pause();
    const wasBreak = t.isBreak;
    openLog({
      activity: t.activity,
      minutes: Math.min(1440, minutes),
      notes: t.label !== DEFAULT_MOVE_TIMER.label ? t.label : '',
      source: 'timer',
      onSaved: () => {
        dispatch({ type: 'moveTimer/set', timer: { ...DEFAULT_MOVE_TIMER } });
        if (wasBreak) dispatch({ type: 'breaks/increment' });
      },
    });
  };

  return (
    <div className="animate-fade-up">
      <PageHeader title="Movement Timer" subtitle="Keeps running while you switch tabs or reload — log the time when you're done" />

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <section className="card card-pad relative overflow-hidden" aria-labelledby="mt-title">
          <div
            className="pointer-events-none absolute -top-24 -left-24 h-72 w-72 rounded-full opacity-70 blur-3xl"
            style={{ background: 'radial-gradient(circle, color-mix(in srgb, var(--effort) 22%, transparent), transparent 70%)' }}
            aria-hidden="true"
          />
          <div className="relative flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 id="mt-title" className="text-lg font-bold tracking-tight text-ink">
                {t.label}
              </h2>
              <p className="text-[13px] text-ink-3">
                {t.activity}
                {t.targetMin ? ` · ${t.targetMin} min target` : ' · open-ended'}
                {t.isBreak ? ' · sedentary break' : ''}
              </p>
            </div>
            {t.running && (
              <span className="inline-flex items-center gap-2 rounded-full bg-accent-soft px-3 py-1 text-xs font-bold text-accent-text">
                <span className="live-dot" aria-hidden="true" /> Live
              </span>
            )}
          </div>

          <div className="relative mt-6 flex flex-col items-center gap-6 md:flex-row md:gap-8">
            <Ring value={progress} size={232} stroke={14} color="var(--effort)" label={`Elapsed ${formatClock(elapsed)}${t.targetMin ? ` of ${t.targetMin} minutes` : ''}`}>
              <span>
                <ActivityIcon name={t.activity} size={22} className="mx-auto mb-1 text-effort" />
                <span className="tnum block text-[48px] leading-none font-extrabold tracking-[-0.04em] text-ink">{formatClock(elapsed)}</span>
                <span className="tnum mt-1.5 block text-xs font-medium text-ink-3">
                  {t.targetMin ? (reached ? 'Target reached!' : `${formatClock(Math.max(0, (target ?? 0) - elapsed))} to go`) : 'Stopwatch'}
                </span>
              </span>
            </Ring>

            <div className="w-full min-w-0 flex-1">
              {reached && (
                <p className="animate-pop-in mb-3 flex items-center gap-2 rounded-2xl bg-success-soft px-3 py-2 text-sm font-semibold text-success-text">
                  <CheckCircle2 size={17} aria-hidden="true" /> Target reached — log it to keep your streak.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {t.running ? (
                  <Button variant="ink" size="lg" icon={<Pause size={18} />} onClick={pause} className="min-w-[130px]">
                    Pause
                  </Button>
                ) : (
                  <Button variant="primary" size="lg" icon={<Play size={18} />} onClick={start} className="min-w-[130px]">
                    {pristine ? 'Start' : 'Resume'}
                  </Button>
                )}
                <Button variant="secondary" size="lg" icon={<Flag size={17} />} onClick={finish} disabled={pristine}>
                  Finish &amp; log
                </Button>
                <Button variant="ghost" size="lg" icon={<RotateCcw size={17} />} onClick={reset} disabled={pristine && t.label === DEFAULT_MOVE_TIMER.label} aria-label="Reset timer">
                  <span className="hidden sm:inline">Reset</span>
                </Button>
              </div>

              <p id="mt-activity" className="mt-5 mb-1.5 text-sm font-semibold text-ink">
                Activity
              </p>
              <div role="radiogroup" aria-labelledby="mt-activity" className="flex flex-wrap gap-1.5">
                {PRESET_ACTIVITIES.map((a) => (
                  <button key={a} type="button" role="radio" aria-checked={t.activity === a} onClick={() => set({ ...t, activity: a })} className="chip px-3 text-[13px]">
                    <ActivityIcon name={a} size={15} />
                    {a}
                  </button>
                ))}
              </div>
              <SoundControls className="mt-4" />
              <p className="mt-3 flex items-start gap-2 text-xs text-ink-3">
                <Info size={14} className="mt-px shrink-0" aria-hidden="true" />
                Time is stored as a start timestamp, so the clock stays accurate across tabs, reloads and sleep. The alarm rings when a target is reached.
              </p>
            </div>
          </div>
        </section>

        <div className="grid min-w-0 content-start gap-5">
          <section className="card card-pad" aria-labelledby="custom-move-title">
            <SectionTitle id="custom-move-title" title="Your own timer" subtitle={`Pick any length — counts down for ${t.activity.toLowerCase()} and rings at the end`} />
            <div className="flex flex-wrap items-center gap-2">
              <Stepper
                id="custom-move-min"
                label="Target minutes"
                unit="min"
                editable
                value={customMin}
                min={CUSTOM_MOVE.min}
                max={CUSTOM_MOVE.max}
                step={5}
                onChange={setCustomMin}
              />
              <Button variant="primary" icon={<Play size={17} />} onClick={startCustom} disabled={!pristine}>
                Start {customMin} min
              </Button>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Target presets">
              {[10, 20, 30, 45, 60, 90].map((m) => (
                <button key={m} type="button" className="chip px-3 text-xs" aria-pressed={customMin === m} onClick={() => setCustomMin(m)}>
                  {m < 60 ? `${m}m` : `${m / 60}h`}
                </button>
              ))}
            </div>
            {!pristine && <p className="mt-2 text-xs text-ink-3">Finish &amp; log or reset the running timer to start a new one.</p>}
          </section>

          <section className="card card-pad" aria-labelledby="presets-title">
            <SectionTitle id="presets-title" title="Quick presets" subtitle="Presets tagged “Break” count toward sedentary-break milestones" />
            <div className="stagger grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
              {MOVE_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => startPreset(p)}
                  className="group flex items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[var(--shadow-card)] active:scale-[0.98]"
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--effort)_14%,transparent)] text-effort">
                    <ActivityIcon name={p.activity} size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-sm font-bold text-ink">
                      <span className="truncate">{p.label}</span>
                      {p.isBreak && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-surface-2 px-1 text-[10px] font-bold text-ink-3 uppercase">
                          <Coffee size={11} aria-hidden="true" /> Break
                        </span>
                      )}
                    </span>
                    <span className="block truncate text-xs text-ink-3">
                      <span className="tnum">{p.minutes} min</span> · {p.blurb}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="card card-pad" aria-labelledby="mt-stats">
            <SectionTitle id="mt-stats" title="Movement breaks" />
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-2xl bg-surface-2 px-3 py-3">
                <p className="text-[11px] font-semibold tracking-wide text-ink-3 uppercase">Breaks completed</p>
                <p className="tnum text-2xl font-extrabold text-ink">{state.breaksCompleted}</p>
              </div>
              <div className="rounded-2xl bg-surface-2 px-3 py-3">
                <p className="text-[11px] font-semibold tracking-wide text-ink-3 uppercase">Timer sessions today</p>
                <p className="tnum text-2xl font-extrabold text-ink">
                  {todayTimer.length}
                  <span className="ml-1 text-sm font-semibold text-ink-3">· {todayTimer.reduce((s, a) => s + a.minutes, 0)} min</span>
                </p>
              </div>
            </div>
            <p className="mt-3 flex items-start gap-2 text-[13px] text-ink-2">
              <Timer size={15} className="mt-0.5 shrink-0 text-ink-3" aria-hidden="true" />
              Every 45–60 minutes of sitting, a 5-minute movement break helps focus and posture.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
