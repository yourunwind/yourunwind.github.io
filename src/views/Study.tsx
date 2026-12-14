import { useMemo, useState, type FormEvent } from 'react';
import {
  BookOpen,
  Check,
  Coffee,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Square,
  StretchHorizontal,
  Target,
  Trash2,
} from 'lucide-react';
import { useApp, useUI } from '../state/context';
import { useNow } from '../hooks/useClock';
import { DEFAULT_SUBJECTS, STUDY_MODES, elapsedMs, formatClock, modeBlurb, phaseDurationMs, studySummary } from '../lib/study';
import { CUSTOM_BREAK, CUSTOM_FOCUS, MOVE_PRESETS, movePresetTimer } from '../lib/defaults';
import { cleanText, validateStudyLog, validateSubject, type FieldErrors } from '../lib/validation';
import { formatShort, relativeLabel, weekdayShort } from '../lib/dates';
import { uid } from '../lib/ids';
import type { StudyMode, StudySession, StudyTimerState } from '../lib/types';
import { DateField } from '../components/DateField';
import { Button } from '../components/ui/Button';
import { EmptyState, Field, FieldError, PageHeader, Ring, Segmented, SectionTitle, Stepper } from '../components/ui/primitives';
import { describedBy } from '../components/ui/aria';
import { SoundControls } from '../components/SoundControls';

const MODE_ORDER: StudyMode[] = ['pomodoro', 'exam', 'deep', 'custom', 'stopwatch'];
const FOCUS_QUICK = [15, 20, 30, 40, 60, 90, 120];
const BREAK_QUICK = [0, 5, 10, 15, 20];

function TimerCard() {
  const { state, dispatch, today } = useApp();
  const { toast, navigate } = useUI();
  const t = state.studyTimer;
  const now = useNow(t.running, 250);
  const [customSubject, setCustomSubject] = useState('');
  const [subjectError, setSubjectError] = useState<string | null>(null);

  const set = (patch: Partial<StudyTimerState>) => dispatch({ type: 'studyTimer/set', timer: { ...t, ...patch } });
  const elapsed = elapsedMs(t, now);
  const isStopwatch = t.mode === 'stopwatch';
  const duration = isStopwatch ? 0 : phaseDurationMs(t, t.phase);
  const remaining = isStopwatch ? elapsed : Math.max(0, duration - elapsed);
  const progress = isStopwatch ? (elapsed % 3_600_000) / 3_600_000 : duration > 0 ? elapsed / duration : 0;
  const pristine = !t.running && t.accumulatedMs === 0;
  const ringColor = t.phase === 'break' ? 'var(--recovery)' : 'var(--sleep)';

  const subjects = useMemo(() => {
    const used = state.study.map((s) => s.subject);
    return [...new Set([...DEFAULT_SUBJECTS, ...used, t.subject])];
  }, [state.study, t.subject]);

  const logSession = (minutes: number, mode: StudySession['mode']) => {
    const session: StudySession = { id: uid('study'), date: today, subject: t.subject, minutes, mode, createdAt: Date.now() };
    dispatch({ type: 'study/add', session });
    return session;
  };

  const start = () => set({ running: true, startedAt: Date.now() });
  const pause = () => set({ running: false, startedAt: null, accumulatedMs: elapsedMs(t, Date.now()) });
  const reset = () => set({ running: false, startedAt: null, accumulatedMs: 0, phase: 'focus' });

  const skip = () => {
    const nowMs = Date.now();
    if (t.phase === 'focus') {
      const mins = Math.floor(elapsedMs(t, nowMs) / 60_000);
      if (mins >= 1) {
        logSession(mins, t.mode);
        toast({ message: `Logged ${mins} min of ${t.subject} — break time`, tone: 'success' });
      } else {
        toast({ message: 'Under a minute of focus — nothing logged. Break started.', tone: 'info' });
      }
      set({ phase: 'break', running: true, startedAt: nowMs, accumulatedMs: 0 });
    } else {
      set({ phase: 'focus', running: false, startedAt: null, accumulatedMs: 0, cycles: t.cycles + 1 });
      toast({ message: 'Break skipped — ready for the next focus block', tone: 'info' });
    }
  };

  const finishStopwatch = () => {
    const mins = Math.floor(elapsedMs(t, Date.now()) / 60_000);
    if (mins < 1) {
      toast({ message: 'Less than a minute — keep going a little longer before logging.', tone: 'warning' });
      return;
    }
    if (mins > 720) {
      toast({ message: 'That is over 12 hours — reset the stopwatch and log the real time manually.', tone: 'warning' });
      return;
    }
    logSession(mins, 'stopwatch');
    set({ running: false, startedAt: null, accumulatedMs: 0 });
    toast({ message: `Logged ${mins} min of ${t.subject} 📚`, tone: 'success' });
  };

  const changeMode = (mode: StudyMode) => {
    if (!pristine && mode !== t.mode) {
      toast({ message: 'Pause and reset the current timer before switching mode.', tone: 'warning' });
      return;
    }
    set({ mode, phase: 'focus', running: false, startedAt: null, accumulatedMs: 0 });
  };

  const addSubject = (e: FormEvent) => {
    e.preventDefault();
    const r = validateSubject(customSubject);
    if (!r.ok) {
      setSubjectError(r.error);
      return;
    }
    setSubjectError(null);
    setCustomSubject('');
    set({ subject: r.value });
  };

  const stretch = () => {
    if (t.running) pause();
    const p = MOVE_PRESETS[0];
    if (!state.moveTimer.running && state.moveTimer.accumulatedMs === 0) {
      dispatch({ type: 'moveTimer/set', timer: movePresetTimer(p, Date.now()) });
      toast({ message: `${p.label} started — study timer paused`, tone: 'info' });
    }
    navigate('/timer');
  };

  return (
    <section className="card card-pad relative overflow-hidden" aria-labelledby="focus-title">
      <div
        className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full opacity-70 blur-3xl transition-colors duration-700"
        style={{ background: `radial-gradient(circle, color-mix(in srgb, ${ringColor} 22%, transparent), transparent 70%)` }}
        aria-hidden="true"
      />
      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <h2 id="focus-title" className="text-lg font-bold tracking-tight text-ink">
          Focus timer
        </h2>
        {t.running && (
          <span className="inline-flex items-center gap-2 rounded-full bg-accent-soft px-3 py-1 text-xs font-bold text-accent-text">
            <span className="live-dot" aria-hidden="true" /> Live
          </span>
        )}
      </div>

      <div className="relative mt-3">
        <Segmented<StudyMode>
          label="Timer mode"
          value={t.mode}
          onChange={changeMode}
          options={MODE_ORDER.map((m) => ({ value: m, label: STUDY_MODES[m].label }))}
          className="w-full sm:w-auto"
        />
        <p className="mt-1.5 text-xs text-ink-3">{modeBlurb(t)}</p>
      </div>

      {t.mode === 'custom' && (
        <div className="animate-fade-in relative mt-3 rounded-2xl border border-line p-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <label htmlFor="custom-focus" className="mb-1.5 block text-sm font-semibold text-ink">
                Focus length
              </label>
              <Stepper
                id="custom-focus"
                label="Focus minutes"
                unit="min"
                editable
                value={t.customFocusMin}
                min={CUSTOM_FOCUS.min}
                max={CUSTOM_FOCUS.max}
                step={5}
                disabled={!pristine || t.phase === 'break'}
                onChange={(v) => set({ customFocusMin: v })}
              />
              <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Focus length presets">
                {FOCUS_QUICK.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className="chip px-3 text-xs"
                    aria-pressed={t.customFocusMin === m}
                    disabled={!pristine || t.phase === 'break'}
                    onClick={() => set({ customFocusMin: m })}
                  >
                    {m < 60 ? `${m}m` : `${m / 60}h`}
                  </button>
                ))}
              </div>
            </div>
            <div className="min-w-0">
              <label htmlFor="custom-break" className="mb-1.5 block text-sm font-semibold text-ink">
                Break length
              </label>
              <Stepper
                id="custom-break"
                label="Break minutes"
                unit="min"
                editable
                value={t.customBreakMin}
                min={CUSTOM_BREAK.min}
                max={CUSTOM_BREAK.max}
                step={5}
                disabled={!pristine || t.phase === 'break'}
                onChange={(v) => set({ customBreakMin: v })}
              />
              <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Break length presets">
                {BREAK_QUICK.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className="chip px-3 text-xs"
                    aria-pressed={t.customBreakMin === m}
                    disabled={!pristine || t.phase === 'break'}
                    onClick={() => set({ customBreakMin: m })}
                  >
                    {m === 0 ? 'No break' : `${m}m`}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <p className="mt-2 text-xs text-ink-3">
            {pristine && t.phase === 'focus'
              ? `Type any length: focus ${CUSTOM_FOCUS.min}–${CUSTOM_FOCUS.max} min, break ${CUSTOM_BREAK.min}–${CUSTOM_BREAK.max} min.`
              : 'Reset the timer to change the lengths.'}
          </p>
        </div>
      )}

      <div className="relative mt-5 flex flex-col items-center gap-5 md:flex-row md:items-center md:gap-8">
        <Ring
          value={progress}
          size={228}
          stroke={14}
          color={ringColor}
          label={`${t.phase === 'break' ? 'Break' : 'Focus'} ${isStopwatch ? 'elapsed' : 'remaining'} ${formatClock(remaining)}`}
        >
          <span>
            <span
              className={`mx-auto mb-1 inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                t.phase === 'break' ? 'bg-[color-mix(in_srgb,var(--recovery)_16%,transparent)] text-ink' : 'bg-[color-mix(in_srgb,var(--sleep)_16%,transparent)] text-ink'
              }`}
            >
              {t.phase === 'break' ? <Coffee size={12} aria-hidden="true" /> : <Target size={12} aria-hidden="true" />}
              {t.phase === 'break' ? 'Break' : isStopwatch ? 'Stopwatch' : 'Focus'}
            </span>
            <span className="tnum block text-[46px] leading-none font-extrabold tracking-[-0.04em] text-ink" aria-live="off">
              {formatClock(remaining)}
            </span>
            <span className="mt-1.5 block max-w-[150px] truncate text-xs font-medium text-ink-3">{t.subject}</span>
            <span className="tnum block text-[11px] text-ink-3">
              {t.cycles} cycle{t.cycles === 1 ? '' : 's'} done
            </span>
          </span>
        </Ring>

        <div className="w-full min-w-0 flex-1">
          <div className="flex flex-wrap gap-2">
            {t.running ? (
              <Button variant="ink" size="lg" icon={<Pause size={18} />} onClick={pause} className="min-w-[130px]">
                Pause
              </Button>
            ) : (
              <Button variant="primary" size="lg" icon={<Play size={18} />} onClick={start} className="min-w-[130px]">
                {pristine ? (t.phase === 'break' ? 'Start break' : 'Start focus') : 'Resume'}
              </Button>
            )}
            {isStopwatch ? (
              <Button variant="secondary" size="lg" icon={<Square size={16} />} onClick={finishStopwatch} disabled={pristine}>
                Finish &amp; log
              </Button>
            ) : (
              <Button variant="secondary" size="lg" icon={<SkipForward size={17} />} onClick={skip} disabled={pristine && t.phase === 'focus'}>
                {t.phase === 'focus' ? 'End & log' : 'Skip break'}
              </Button>
            )}
            <Button variant="ghost" size="lg" icon={<RotateCcw size={17} />} onClick={reset} disabled={pristine && t.phase === 'focus'} aria-label="Reset timer">
              <span className="hidden sm:inline">Reset</span>
            </Button>
          </div>

          <div className="mt-4">
            <p id="subject-label" className="mb-1.5 text-sm font-semibold text-ink">
              Subject
            </p>
            <div role="radiogroup" aria-labelledby="subject-label" className="flex flex-wrap gap-1.5">
              {subjects.map((s) => (
                <button key={s} type="button" role="radio" aria-checked={t.subject === s} onClick={() => set({ subject: s })} className="chip px-3 text-[13px]">
                  {s}
                </button>
              ))}
            </div>
            <form onSubmit={addSubject} noValidate className="mt-2 flex gap-2">
              <label htmlFor="custom-subject" className="sr-only">
                Custom subject
              </label>
              <input
                id="custom-subject"
                type="text"
                maxLength={40}
                value={customSubject}
                placeholder="Add a subject (e.g. Economics)"
                onChange={(e) => {
                  setCustomSubject(e.target.value);
                  if (subjectError) setSubjectError(null);
                }}
                aria-invalid={subjectError ? true : undefined}
                aria-describedby={describedBy('custom-subject', subjectError ?? undefined)}
                className="input min-w-0 flex-1"
              />
              <Button type="submit" variant="secondary" icon={<Plus size={16} />}>
                Use
              </Button>
            </form>
            {subjectError && <FieldError id="custom-subject-error">{subjectError}</FieldError>}
          </div>

          <SoundControls className="mt-4" />

          <button
            type="button"
            onClick={stretch}
            className="group mt-3 flex w-full items-center gap-3 rounded-2xl border border-line bg-surface-2/70 px-3 py-2.5 text-left transition hover:border-line-strong hover:bg-surface-2"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--effort)_16%,transparent)] text-effort">
              <StretchHorizontal size={19} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-ink">Take a 5-min stretch break</span>
              <span className="block truncate text-xs text-ink-3">Pauses study and starts the Movement Timer — counts toward your streak</span>
            </span>
          </button>
        </div>
      </div>
    </section>
  );
}

function TasksCard() {
  const { state, dispatch } = useApp();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const done = state.tasks.filter((t) => t.done).length;

  const add = (e: FormEvent) => {
    e.preventDefault();
    const v = cleanText(text, 200).replace(/\s+/g, ' ');
    if (!v) return setError('Type a task first.');
    if (v.length > 80) return setError('Keep tasks to 80 characters or fewer.');
    if (state.tasks.length >= 50) return setError('That is a lot of tasks! Clear some finished ones first.');
    dispatch({ type: 'task/add', task: { id: uid('task'), text: v, done: false, createdAt: Date.now() } });
    setText('');
    setError(null);
  };

  return (
    <section className="card card-pad" aria-labelledby="tasks-title">
      <SectionTitle id="tasks-title" title="Study checklist" subtitle={`${done}/${state.tasks.length} done`} />
      <form onSubmit={add} noValidate className="flex gap-2">
        <label htmlFor="task-input" className="sr-only">
          New task
        </label>
        <input
          id="task-input"
          type="text"
          value={text}
          maxLength={120}
          placeholder="e.g. Revise chapter 4 notes"
          onChange={(e) => {
            setText(e.target.value);
            if (error) setError(null);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy('task-input', error ?? undefined)}
          className="input min-w-0 flex-1"
        />
        <Button type="submit" variant="ink" icon={<Plus size={16} />} aria-label="Add task">
          <span className="hidden sm:inline">Add</span>
        </Button>
      </form>
      {error && <FieldError id="task-input-error">{error}</FieldError>}
      {state.tasks.length === 0 ? (
        <p className="mt-4 text-sm text-ink-3">No tasks yet — list what this session should achieve.</p>
      ) : (
        <ul className="mt-3 space-y-1">
          {[...state.tasks]
            .sort((a, b) => Number(a.done) - Number(b.done) || a.createdAt - b.createdAt)
            .map((task) => (
              <li key={task.id} className="group flex items-center gap-1 rounded-xl transition hover:bg-surface-2">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={task.done}
                  onClick={() => dispatch({ type: 'task/toggle', id: task.id })}
                  className="flex min-h-11 min-w-0 flex-1 items-center gap-3 px-2 text-left"
                >
                  <span
                    className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 transition-all ${
                      task.done ? 'border-accent bg-accent text-accent-ink' : 'border-line-strong'
                    }`}
                    aria-hidden="true"
                  >
                    {task.done && <Check size={13} strokeWidth={3.2} />}
                  </span>
                  <span className={`min-w-0 flex-1 truncate text-sm ${task.done ? 'text-ink-3 line-through' : 'font-medium text-ink'}`}>{task.text}</span>
                </button>
                <button
                  type="button"
                  onClick={() => dispatch({ type: 'task/remove', id: task.id })}
                  aria-label={`Delete task: ${task.text}`}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-ink-3 transition hover:bg-danger-soft hover:text-danger-text sm:h-9 sm:w-9"
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
        </ul>
      )}
    </section>
  );
}

function ManualLogCard() {
  const { state, dispatch, today } = useApp();
  const { toast } = useUI();
  const [input, setInput] = useState({ date: today, subject: state.studyTimer.subject, minutes: '' });
  const [errors, setErrors] = useState<FieldErrors<'date' | 'subject' | 'minutes'>>({});
  const [submitted, setSubmitted] = useState(false);

  const update = (patch: Partial<typeof input>) => {
    const next = { ...input, ...patch };
    setInput(next);
    if (submitted) {
      const r = validateStudyLog(next, today);
      setErrors(r.ok ? {} : r.errors);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const r = validateStudyLog(input, today);
    if (!r.ok) {
      setErrors(r.errors);
      const first = (['date', 'subject', 'minutes'] as const).find((k) => r.errors[k]);
      document.getElementById(`study-${first}`)?.focus();
      return;
    }
    dispatch({ type: 'study/add', session: { id: uid('study'), ...r.value, mode: 'manual', createdAt: Date.now() } });
    toast({ message: `Logged ${r.value.minutes} min of ${r.value.subject}`, tone: 'success' });
    setInput({ date: input.date, subject: input.subject, minutes: '' });
    setSubmitted(false);
    setErrors({});
  };

  return (
    <section className="card card-pad" aria-labelledby="manual-title">
      <SectionTitle id="manual-title" title="Log study manually" subtitle="For sessions you timed elsewhere — syncs to your balance" />
      <form onSubmit={submit} noValidate className="space-y-4">
        <Field id="study-date" label="Date" error={errors.date}>
          <DateField id="study-date" value={input.date} onChange={(date) => update({ date })} today={today} error={errors.date} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="study-subject" label="Subject" error={errors.subject}>
            <input
              id="study-subject"
              type="text"
              list="study-subjects"
              maxLength={40}
              value={input.subject}
              onChange={(e) => update({ subject: e.target.value })}
              aria-invalid={errors.subject ? true : undefined}
              aria-describedby={describedBy('study-subject', errors.subject)}
              className="input"
            />
            <datalist id="study-subjects">
              {DEFAULT_SUBJECTS.map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
          </Field>
          <Field id="study-minutes" label="Minutes" error={errors.minutes} hint="Whole minutes, 1–720.">
            <input
              id="study-minutes"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="e.g. 45"
              value={input.minutes}
              onChange={(e) => update({ minutes: e.target.value })}
              aria-invalid={errors.minutes ? true : undefined}
              aria-describedby={describedBy('study-minutes', errors.minutes, true)}
              className="input tnum"
            />
          </Field>
        </div>
        <Button type="submit" variant="primary" icon={<BookOpen size={17} />}>
          Save study session
        </Button>
      </form>
    </section>
  );
}

function SummaryCard() {
  const { state, dispatch, today } = useApp();
  const { toast } = useUI();
  const sum = studySummary(state.study, today);
  const max = Math.max(60, ...sum.daily.map((d) => d.minutes));
  const subjMax = Math.max(1, ...sum.bySubject.map((b) => b.minutes));
  const recent = [...state.study].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt).slice(0, 6);
  const target = state.settings.studyTarget;

  const remove = (s: StudySession) => {
    dispatch({ type: 'study/remove', id: s.id });
    toast({ message: `Removed ${s.minutes} min of ${s.subject}`, tone: 'info', actionLabel: 'Undo', duration: 6000, onAction: () => dispatch({ type: 'study/add', session: s }) });
  };

  return (
    <section className="card card-pad" aria-labelledby="study-sum">
      <SectionTitle id="study-sum" title="This week's study" subtitle="Rolling last 7 days" />
      <div className="grid grid-cols-3 gap-2">
        {[
          { label: 'Today', value: `${Math.round((sum.todayMinutes / 60) * 10) / 10}h`, sub: `${sum.todaySessions} sessions` },
          { label: 'Week', value: `${sum.weekHours}h`, sub: `${sum.weekMinutes} min` },
          { label: 'Daily avg', value: `${sum.avgDailyHours}h`, sub: `target ${target}h` },
        ].map((k) => (
          <div key={k.label} className="rounded-2xl bg-surface-2 px-3 py-2.5">
            <p className="text-[11px] font-semibold tracking-wide text-ink-3 uppercase">{k.label}</p>
            <p className="tnum text-xl font-extrabold text-ink">{k.value}</p>
            <p className="tnum truncate text-[11px] text-ink-3">{k.sub}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid h-28 grid-cols-7 items-end gap-2" aria-hidden="true">
        {sum.daily.map((d) => (
          <div key={d.date} className="group relative flex h-full flex-col items-center justify-end gap-1">
            <div
              className="w-full max-w-6 rounded-t-[4px] bg-sleep transition-all duration-700"
              style={{ height: `${Math.max(d.minutes ? 4 : 1, (d.minutes / max) * 100)}%`, opacity: d.date === today ? 1 : 0.7 }}
            />
            <span className="tnum pointer-events-none absolute -top-1 left-1/2 z-10 -translate-x-1/2 -translate-y-full rounded-lg bg-ink px-2 py-1 text-[11px] font-semibold whitespace-nowrap text-surface opacity-0 shadow-lg transition group-hover:opacity-100">
              {d.minutes} min
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-2 border-t border-line pt-1 text-center" aria-hidden="true">
        {sum.daily.map((d) => (
          <span key={d.date} className="text-[11px] font-semibold text-ink-3">
            {d.date === today ? 'Today' : weekdayShort(d.date)}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>Study minutes per day, last 7 days</caption>
        <tbody>
          {sum.daily.map((d) => (
            <tr key={d.date}>
              <th scope="row">{d.date}</th>
              <td>{d.minutes} minutes</td>
            </tr>
          ))}
        </tbody>
      </table>

      {sum.bySubject.length > 0 && (
        <div className="mt-4 space-y-2">
          <p className="eyebrow">By subject</p>
          {sum.bySubject.slice(0, 5).map((b) => (
            <div key={b.subject} className="grid grid-cols-[96px_minmax(0,1fr)_56px] items-center gap-2 text-sm">
              <span className="truncate font-medium text-ink-2">{b.subject}</span>
              <span className="h-2.5 overflow-hidden rounded-full bg-surface-2">
                <span className="block h-full rounded-full bg-sleep" style={{ width: `${(b.minutes / subjMax) * 100}%` }} />
              </span>
              <span className="tnum text-right font-semibold text-ink">{b.minutes}m</span>
            </div>
          ))}
        </div>
      )}

      <div className="mt-4">
        <p className="eyebrow mb-1">Recent sessions</p>
        {recent.length === 0 ? (
          <EmptyState icon={<BookOpen size={22} />} title="No study logged" body="Start a focus block or log one manually." />
        ) : (
          <ul className="divide-y divide-line">
            {recent.map((s) => (
              <li key={s.id} className="flex items-center gap-2 py-1.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{s.subject}</p>
                  <p className="tnum text-xs text-ink-3">
                    {relativeLabel(s.date, today) === 'Today' ? 'Today' : formatShort(s.date)} · {s.mode === 'manual' ? 'Manual' : STUDY_MODES[s.mode].label}
                  </p>
                </div>
                <span className="tnum text-sm font-bold text-ink">{s.minutes}m</span>
                <button
                  type="button"
                  onClick={() => remove(s)}
                  aria-label={`Delete ${s.subject} session on ${s.date}`}
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-ink-3 transition hover:bg-danger-soft hover:text-danger-text sm:h-9 sm:w-9"
                >
                  <Trash2 size={15} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

export function Study() {
  return (
    <div className="animate-fade-up">
      <PageHeader title="Study Zone" subtitle="Pomodoro, exam sprints and deep focus — study time syncs to your daily balance" />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 content-start gap-5">
          <TimerCard />
          <ManualLogCard />
        </div>
        <div className="grid min-w-0 content-start gap-5">
          <TasksCard />
          <SummaryCard />
        </div>
      </div>
    </div>
  );
}
