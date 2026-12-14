import { useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Bell,
  CloudUpload,
  Database,
  FileDown,
  FileJson,
  FileUp,
  HeartPulse,
  Moon,
  RotateCcw,
  Save,
  Sparkles,
  Sun,
  Trash2,
  UserRound,
  Volume2,
} from 'lucide-react';
import { useApp, useUI } from '../state/context';
import { STORAGE_KEY } from '../state/storage';
import { backupFileName, createBackup, parseBackup, type SanitizeReport } from '../lib/backup';
import { activitiesToCSV, csvFileName } from '../lib/csv';
import { downloadText, readFileText } from '../lib/browser';
import { buildSampleState } from '../lib/sampleData';
import { emptyState } from '../lib/defaults';
import { CLIMATE_LABELS } from '../lib/hydration';
import { GOAL_PRESETS, validateProfile, type FieldErrors, type ProfileField, type ProfileInput } from '../lib/validation';
import type { AppState, Climate, Settings } from '../lib/types';
import { Button } from '../components/ui/Button';
import { Field, PageHeader, SectionTitle, Segmented, Toggle } from '../components/ui/primitives';
import { describedBy } from '../components/ui/aria';

const ORDER: ProfileField[] = ['name', 'weeklyGoal', 'sleepTarget', 'studyTarget', 'recoveryTarget', 'weightKg', 'calorieGoal', 'climate'];

function toInput(s: Settings): ProfileInput {
  return {
    name: s.name,
    weeklyGoal: String(s.weeklyGoal),
    sleepTarget: String(s.sleepTarget),
    studyTarget: String(s.studyTarget),
    recoveryTarget: String(s.recoveryTarget),
    weightKg: String(s.weightKg),
    calorieGoal: String(s.calorieGoal),
    climate: s.climate,
  };
}

function ProfileForm() {
  const { state, dispatch } = useApp();
  const { toast } = useUI();
  const [input, setInput] = useState<ProfileInput>(() => toInput(state.settings));
  const [errors, setErrors] = useState<FieldErrors<ProfileField>>({});
  const [submitted, setSubmitted] = useState(false);
  const initial = toInput(state.settings);
  const dirty = (Object.keys(initial) as ProfileField[]).some((k) => initial[k] !== input[k]);

  const update = (patch: Partial<ProfileInput>) => {
    const next = { ...input, ...patch };
    setInput(next);
    if (submitted) {
      const r = validateProfile(next);
      setErrors(r.ok ? {} : r.errors);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const r = validateProfile(input);
    if (!r.ok) {
      setErrors(r.errors);
      const first = ORDER.find((k) => r.errors[k]);
      document.getElementById(`pf-${first}`)?.focus();
      return;
    }
    dispatch({ type: 'settings/update', patch: r.value });
    setInput(toInput({ ...state.settings, ...r.value }));
    setErrors({});
    setSubmitted(false);
    toast({ message: 'Targets saved — every view has been recalculated', tone: 'success' });
  };

  const text = (key: Exclude<ProfileField, 'climate'>, label: string, opts: { unit?: string; hint?: string; mode?: 'numeric' | 'decimal' | 'text' } = {}) => (
    <Field id={`pf-${key}`} label={label} error={errors[key]} hint={opts.hint}>
      <div className="relative">
        <input
          id={`pf-${key}`}
          type="text"
          inputMode={opts.mode ?? 'numeric'}
          autoComplete="off"
          value={input[key]}
          onChange={(e) => {
            const patch: Partial<ProfileInput> = {};
            patch[key] = e.target.value;
            update(patch);
          }}
          aria-invalid={errors[key] ? true : undefined}
          aria-describedby={describedBy(`pf-${key}`, errors[key], Boolean(opts.hint))}
          className={`input ${opts.mode !== 'text' ? 'tnum' : ''} ${opts.unit ? 'pr-14' : ''}`}
        />
        {opts.unit && <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-ink-3">{opts.unit}</span>}
      </div>
    </Field>
  );

  const errCount = Object.keys(errors).length;

  return (
    <form onSubmit={submit} noValidate className="card card-pad" aria-labelledby="pf-title">
      <SectionTitle id="pf-title" title="Profile & targets" subtitle="Used for goals, hydration, calories and readiness" />
      {errCount > 0 && (
        <div role="alert" className="mb-4 rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm font-medium text-danger-text">
          Please fix {errCount} field{errCount === 1 ? '' : 's'} — nothing has been saved yet.
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {text('name', 'Display name', { mode: 'text', hint: 'A nickname is fine — stays in this browser.' })}
        <div>
          {text('weeklyGoal', 'Weekly active-minutes goal', { unit: 'min', hint: 'Whole number, 10–4200.' })}
          <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Goal presets">
            {GOAL_PRESETS.map((g) => (
              <button key={g} type="button" className="chip tnum px-3 text-[13px]" aria-pressed={input.weeklyGoal === String(g)} onClick={() => update({ weeklyGoal: String(g) })}>
                {g}
              </button>
            ))}
          </div>
        </div>
        {text('sleepTarget', 'Sleep target', { unit: 'h', mode: 'decimal', hint: '4–12 hours, one decimal.' })}
        {text('studyTarget', 'Study target', { unit: 'h', mode: 'decimal', hint: '0.5–16 hours per day.' })}
        {text('recoveryTarget', 'Recovery target', { unit: 'min', hint: 'Stretching, mobility, foam rolling: 5–240.' })}
        {text('weightKg', 'Body weight', { unit: 'kg', hint: 'Whole kg, 25–250. Used for water & calories.' })}
        {text('calorieGoal', 'Daily calorie goal', { unit: 'kcal', hint: '1000–5000.' })}
        <Field id="pf-climate" label="Climate" error={errors.climate} hint="Adds a hydration bonus on warm or hot days.">
          <select
            id="pf-climate"
            value={input.climate}
            onChange={(e) => update({ climate: e.target.value })}
            aria-describedby={describedBy('pf-climate', errors.climate, true)}
            className="input"
          >
            {(['temperate', 'warm', 'hot'] as Climate[]).map((c) => (
              <option key={c} value={c}>
                {CLIMATE_LABELS[c]}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <Button
          variant="ghost"
          icon={<RotateCcw size={16} />}
          disabled={!dirty}
          onClick={() => {
            setInput(toInput(state.settings));
            setErrors({});
            setSubmitted(false);
          }}
        >
          Discard
        </Button>
        <Button type="submit" variant="primary" icon={<Save size={17} />} disabled={!dirty}>
          Save targets
        </Button>
      </div>
    </form>
  );
}

function reportSummary(state: AppState, report: SanitizeReport): string {
  const dropped = Object.values(report.dropped).reduce((a, b) => a + b, 0);
  const parts = [
    `${state.activities.length} activities`,
    `${state.water.length} water logs`,
    `${state.food.length} meals`,
    `${state.study.length} study sessions`,
  ];
  return `${parts.join(' · ')}${dropped ? ` — ${dropped} invalid record${dropped === 1 ? '' : 's'} skipped` : ''}${
    report.settingsReset.length ? ` — reset: ${report.settingsReset.join(', ')}` : ''
  }`;
}

function DataCard() {
  const { state, dispatch, today } = useApp();
  const { toast, openModal } = useUI();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ state: AppState; summary: string; name: string } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmSample, setConfirmSample] = useState(false);

  let bytes = 0;
  try {
    bytes = (localStorage.getItem(STORAGE_KEY) ?? '').length;
  } catch {
    bytes = 0;
  }
  const records = state.activities.length + state.water.length + state.food.length + state.study.length + state.tasks.length;

  const exportJson = () => {
    downloadText(backupFileName(today), createBackup(state), 'application/json');
    toast({ message: 'Backup downloaded — keep it somewhere safe', tone: 'success' });
  };

  const exportCsv = () => {
    downloadText(csvFileName(today), activitiesToCSV(state.activities), 'text/csv');
    toast({ message: `Exported ${state.activities.length} activities to CSV`, tone: 'success' });
  };

  const onFile = async (file: File | undefined) => {
    setImportError(null);
    setPending(null);
    if (!file) return;
    try {
      const text = await readFileText(file);
      const r = parseBackup(text, today);
      if (!r.ok) {
        setImportError(r.error);
        return;
      }
      setPending({ state: r.state, summary: reportSummary(r.state, r.report), name: file.name });
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Could not read that file.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const applyImport = () => {
    if (!pending) return;
    const previous = state;
    dispatch({ type: 'state/replace', state: { ...pending.state, settings: { ...pending.state.settings, theme: state.settings.theme } } });
    setPending(null);
    toast({
      message: 'Backup restored',
      tone: 'success',
      actionLabel: 'Undo',
      duration: 8000,
      onAction: () => dispatch({ type: 'state/replace', state: previous }),
    });
  };

  const loadSample = () => {
    const previous = state;
    dispatch({ type: 'state/replace', state: buildSampleState(today, state.settings.theme) });
    setConfirmSample(false);
    toast({
      message: 'Sample data loaded (fictional student “Kiran”)',
      tone: 'success',
      actionLabel: 'Undo',
      duration: 8000,
      onAction: () => dispatch({ type: 'state/replace', state: previous }),
    });
  };

  const clearAll = () => {
    dispatch({ type: 'state/replace', state: emptyState(state.settings.theme) });
    setConfirmClear(false);
    toast({ message: 'All data cleared from this browser', tone: 'info' });
  };

  const tools = [
    { icon: <FileJson size={18} />, title: 'Export JSON backup', body: 'Everything: activities, targets, water, food, study.', onClick: exportJson },
    { icon: <FileDown size={18} />, title: 'Export activities CSV', body: 'Open in Excel, Sheets or Numbers.', onClick: exportCsv },
    { icon: <FileUp size={18} />, title: 'Restore JSON backup', body: 'Validated and sanitised before anything changes.', onClick: () => fileRef.current?.click() },
    { icon: <HeartPulse size={18} />, title: 'Import health data', body: 'CSV/JSON workouts with duplicate protection.', onClick: () => openModal('import') },
    { icon: <Bell size={18} />, title: 'Reminders', body: 'Hydration, movement, posture & sleep nudges.', onClick: () => openModal('reminders') },
    { icon: <CloudUpload size={18} />, title: 'Cloud sync (optional)', body: 'Move data to another device with a code.', onClick: () => openModal('sync') },
  ];

  return (
    <section className="card card-pad" aria-labelledby="data-title">
      <SectionTitle id="data-title" title="Your data" subtitle="Stored only in this browser (localStorage) — no login, no tracking" />
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl bg-surface-2 px-4 py-3 text-sm text-ink-2">
        <span className="inline-flex items-center gap-1.5">
          <Database size={15} aria-hidden="true" />
          <b className="tnum text-ink">{records}</b> records
        </span>
        <span className="tnum">{(bytes / 1024).toFixed(1)} KB used</span>
        <span>Saved automatically on every change</span>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        {tools.map((t) => (
          <button
            key={t.title}
            type="button"
            onClick={t.onClick}
            className="flex items-center gap-3 rounded-2xl border border-line bg-surface px-3 py-2.5 text-left transition-all hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[var(--shadow-card)]"
          >
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-2 text-ink-2" aria-hidden="true">
              {t.icon}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-bold text-ink">{t.title}</span>
              <span className="block text-xs text-ink-3">{t.body}</span>
            </span>
          </button>
        ))}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => void onFile(e.target.files?.[0])}
      />

      {importError && (
        <p role="alert" className="mt-3 rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm font-medium text-danger-text">
          {importError} Nothing was changed.
        </p>
      )}
      {pending && (
        <div role="alertdialog" aria-labelledby="restore-title" aria-describedby="restore-desc" className="animate-fade-in mt-3 rounded-2xl border border-warning/40 bg-warning-soft px-4 py-3">
          <p id="restore-title" className="text-sm font-bold text-ink">
            Restore “{pending.name}”?
          </p>
          <p id="restore-desc" className="mt-0.5 text-[13px] text-ink-2">
            {pending.summary}. This replaces the data currently in this browser.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button variant="ink" size="sm" onClick={applyImport} data-autofocus>
              Replace my data
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setPending(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      <div className="mt-5 grid gap-3 border-t border-line pt-5 sm:grid-cols-2">
        <div className="rounded-2xl border border-line p-4">
          <p className="flex items-center gap-2 text-sm font-bold text-ink">
            <Sparkles size={16} aria-hidden="true" /> Load sample data
          </p>
          <p className="mt-1 text-[13px] text-ink-3">A fictional student's month of activities, water, meals and study — great for a demo.</p>
          {confirmSample ? (
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Confirm loading sample data">
              <Button variant="ink" size="sm" onClick={loadSample}>
                Yes, replace with sample
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmSample(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button variant="secondary" size="sm" className="mt-3" onClick={() => (records > 0 ? setConfirmSample(true) : loadSample())}>
              Load sample data
            </Button>
          )}
        </div>
        <div className={`rounded-2xl border p-4 transition-colors ${confirmClear ? 'border-danger/40 bg-danger-soft' : 'border-line'}`}>
          <p className="flex items-center gap-2 text-sm font-bold text-ink">
            <Trash2 size={16} aria-hidden="true" /> Clear all data
          </p>
          {confirmClear ? (
            <>
              <p className="mt-1 flex items-start gap-1.5 text-[13px] font-medium text-danger-text" role="alert">
                <AlertTriangle size={15} className="mt-px shrink-0" aria-hidden="true" />
                This permanently deletes {records} records and resets your targets. Export a backup first if you might need them.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="danger" size="sm" onClick={clearAll}>
                  Yes, delete everything
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmClear(false)}>
                  Keep my data
                </Button>
              </div>
            </>
          ) : (
            <>
              <p className="mt-1 text-[13px] text-ink-3">Removes everything FitStreak stored in this browser. Two-step confirmation.</p>
              <Button variant="secondary" size="sm" className="mt-3 hover:border-danger/40 hover:text-danger-text" onClick={() => setConfirmClear(true)}>
                Clear all…
              </Button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function PreferencesCard() {
  const { state, dispatch } = useApp();
  return (
    <section className="card card-pad" aria-labelledby="prefs-title">
      <SectionTitle id="prefs-title" title="Preferences" />
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-sm font-semibold text-ink">
            {state.settings.theme === 'dark' ? <Moon size={16} aria-hidden="true" /> : <Sun size={16} aria-hidden="true" />} Theme
          </span>
          <Segmented
            size="sm"
            label="Theme"
            value={state.settings.theme}
            onChange={(theme) => dispatch({ type: 'settings/update', patch: { theme } })}
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
        </div>
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="pref-sound" className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Volume2 size={16} aria-hidden="true" /> Timer chime
          </label>
          <Toggle id="pref-sound" label="Timer chime" checked={state.settings.soundOn} onChange={(soundOn) => dispatch({ type: 'settings/update', patch: { soundOn } })} />
        </div>
      </div>
    </section>
  );
}

export function Profile() {
  const { state } = useApp();
  return (
    <div className="animate-fade-up">
      <PageHeader title="Personal Data" subtitle="Your targets, preferences and everything stored in this browser" />
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="grid min-w-0 content-start gap-5">
          <ProfileForm key={Object.values(toInput(state.settings)).join('|')} />
          <PreferencesCard />
        </div>
        <div className="grid min-w-0 content-start gap-5">
          <DataCard />
          <section className="card card-pad text-sm text-ink-2" aria-labelledby="privacy-title">
            <h2 id="privacy-title" className="flex items-center gap-2 font-bold text-ink">
              <UserRound size={16} aria-hidden="true" /> Privacy
            </h2>
            <p className="mt-1.5">
              FitStreak needs no account. Data never leaves this device unless you export it, tap “Ask AI coach” (it receives only your nickname and weekly
              summary numbers — no notes or history) or create a sync code.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
