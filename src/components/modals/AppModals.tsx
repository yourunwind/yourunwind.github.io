import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  Bell,
  BellRing,
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Copy,
  Droplets,
  FileDown,
  FileUp,
  Footprints,
  HeartPulse,
  Moon,
  PersonStanding,
  Target,
  TriangleAlert,
} from 'lucide-react';
import { useApp, useUI } from '../../state/context';
import { GOAL_PRESETS, validateWeeklyGoal } from '../../lib/validation';
import { notificationsSupported, readFileText, requestNotificationPermission, downloadText } from '../../lib/browser';
import { parseHealthImport, type ImportOutcome } from '../../lib/healthImport';
import { createBackup, parseBackup } from '../../lib/backup';
import { pullSync, pushSync } from '../../lib/api';
import { addDays } from '../../lib/dates';
import type { AppState, ReminderSettings } from '../../lib/types';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Field, FieldError, Toggle } from '../ui/primitives';
import { describedBy } from '../ui/aria';

/* ---------------- Weekly goal ---------------- */

function GoalForm({ onDone }: { onDone: () => void }) {
  const { state, dispatch } = useApp();
  const { toast } = useUI();
  const [raw, setRaw] = useState(String(state.settings.weeklyGoal));
  const [error, setError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const r = validateWeeklyGoal(raw);
    if (!r.ok) {
      setError(r.error);
      document.getElementById('goal-input')?.focus();
      return;
    }
    dispatch({ type: 'settings/update', patch: { weeklyGoal: r.value } });
    toast({ message: `Weekly goal set to ${r.value} minutes (~${Math.round(r.value / 7)} min/day)`, tone: 'success' });
    onDone();
  };

  const n = Number(raw);
  const perDay = /^\d+$/.test(raw.trim()) && n > 0 ? Math.round(n / 7) : null;

  return (
    <form id="goal-form" onSubmit={submit} noValidate className="space-y-4">
      <Field id="goal-input" label="Active minutes per week" error={error ?? undefined} hint="Whole number between 10 and 4200. WHO suggests 150–300 for adults; teens benefit from ~420.">
        <div className="relative">
          <input
            id="goal-input"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            data-autofocus
            value={raw}
            onChange={(e) => {
              setRaw(e.target.value);
              if (error) setError(null);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy('goal-input', error ?? undefined, true)}
            className="input tnum pr-14 text-lg font-semibold"
          />
          <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-ink-3">min</span>
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="Goal presets">
        {GOAL_PRESETS.map((g) => (
          <button
            key={g}
            type="button"
            aria-pressed={raw.trim() === String(g)}
            onClick={() => {
              setRaw(String(g));
              setError(null);
            }}
            className="chip flex-col justify-center gap-0 py-2"
          >
            <span className="tnum text-base font-bold">{g}</span>
            <span className="tnum text-[11px] font-medium opacity-75">{Math.round(g / 7)} min/day</span>
          </button>
        ))}
      </div>
      {perDay !== null && !error && (
        <p className="tnum rounded-2xl bg-surface-2 px-4 py-2.5 text-sm text-ink-2">
          That's about <b className="text-ink">{perDay} minutes a day</b> across the rolling 7-day week.
        </p>
      )}
    </form>
  );
}

export function GoalModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Weekly goal"
      description="“This week” is the last 7 days including today."
      icon={<Target size={19} />}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="goal-form">
            Save goal
          </Button>
        </>
      }
    >
      <GoalForm onDone={onClose} />
    </Modal>
  );
}

/* ---------------- Reminders ---------------- */

const INTERVALS = {
  hydration: [30, 45, 60, 90, 120],
  movement: [30, 45, 60, 90],
  posture: [20, 30, 45, 60],
};

function RemindersForm({ onDone }: { onDone: () => void }) {
  const { state, dispatch } = useApp();
  const { toast } = useUI();
  const [r, setR] = useState<ReminderSettings>(state.reminders);
  const [perm, setPerm] = useState<NotificationPermission | 'unsupported'>(() => (notificationsSupported() ? Notification.permission : 'unsupported'));
  const [timeError, setTimeError] = useState<string | null>(null);

  const rows: { key: 'hydration' | 'movement' | 'posture'; label: string; body: string; icon: ReactNode }[] = [
    { key: 'hydration', label: 'Drink water', body: 'A nudge to sip between classes', icon: <Droplets size={17} /> },
    { key: 'movement', label: 'Move', body: 'Stand up and walk or stretch', icon: <Footprints size={17} /> },
    { key: 'posture', label: 'Posture check', body: 'Shoulders down, screen at eye level', icon: <PersonStanding size={17} /> },
  ];

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (r.sleep && !/^([01]\d|2[0-3]):[0-5]\d$/.test(r.sleepAt)) {
      setTimeError('Enter a bedtime like 22:30 (24-hour HH:MM).');
      return;
    }
    dispatch({ type: 'reminders/set', reminders: r });
    const count = [r.hydration, r.movement, r.posture, r.sleep].filter(Boolean).length;
    toast({
      message: count ? `${count} reminder${count === 1 ? '' : 's'} on${perm === 'granted' ? '' : ' — shown as in-app toasts while FitStreak is open'}` : 'All reminders off',
      tone: 'success',
    });
    onDone();
  };

  const ask = async () => {
    const p = await requestNotificationPermission();
    setPerm(p);
    if (p === 'denied') toast({ message: 'Notifications are blocked in this browser — reminders will appear as in-app toasts.', tone: 'warning' });
  };

  return (
    <form id="reminders-form" onSubmit={save} noValidate className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-surface-2 px-4 py-3">
        <BellRing size={18} className="shrink-0 text-ink-2" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-[13px] text-ink-2">
          {perm === 'granted'
            ? 'System notifications are enabled.'
            : perm === 'unsupported'
              ? 'This browser has no notifications — reminders show as in-app toasts.'
              : perm === 'denied'
                ? 'Notifications are blocked — reminders show as in-app toasts.'
                : 'Allow notifications to get reminders even when the tab is in the background.'}
        </p>
        {perm === 'default' && (
          <Button variant="secondary" size="sm" onClick={() => void ask()}>
            Allow
          </Button>
        )}
      </div>

      {rows.map((row) => {
        const everyKey = `${row.key}EveryMin` as const;
        return (
          <div key={row.key} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line px-3 py-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface-2 text-ink-2" aria-hidden="true">
              {row.icon}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-ink">{row.label}</p>
              <p className="text-xs text-ink-3">{row.body}</p>
            </div>
            <label htmlFor={`rem-${row.key}`} className="sr-only">
              {row.label} interval
            </label>
            <select
              id={`rem-${row.key}`}
              value={r[everyKey]}
              disabled={!r[row.key]}
              onChange={(e) => {
                const next = { ...r };
                next[everyKey] = Number(e.target.value);
                setR(next);
              }}
              className="input h-11 w-auto py-0 pr-8 text-sm disabled:opacity-50 sm:h-9"
            >
              {INTERVALS[row.key].map((m) => (
                <option key={m} value={m}>
                  every {m} min
                </option>
              ))}
            </select>
            <Toggle
              label={`${row.label} reminders`}
              checked={r[row.key]}
              onChange={(v) => {
                const next = { ...r };
                next[row.key] = v;
                setR(next);
              }}
            />
          </div>
        );
      })}

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line px-3 py-2.5">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-surface-2 text-ink-2" aria-hidden="true">
          <Moon size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-ink">Wind down for sleep</p>
          <p className="text-xs text-ink-3">Once a day, 30 min before bedtime</p>
        </div>
        <label htmlFor="rem-sleep-at" className="sr-only">
          Bedtime
        </label>
        <input
          id="rem-sleep-at"
          type="time"
          value={r.sleepAt}
          disabled={!r.sleep}
          onChange={(e) => {
            setR({ ...r, sleepAt: e.target.value });
            setTimeError(null);
          }}
          aria-invalid={timeError ? true : undefined}
          aria-describedby={describedBy('rem-sleep-at', timeError ?? undefined)}
          className="input tnum h-11 w-auto py-0 text-sm disabled:opacity-50 sm:h-9"
        />
        <Toggle label="Sleep reminder" checked={r.sleep} onChange={(v) => setR({ ...r, sleep: v })} />
      </div>
      {timeError && <FieldError id="rem-sleep-at-error">{timeError}</FieldError>}
    </form>
  );
}

export function RemindersModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Reminders"
      description="Gentle nudges while FitStreak is open in a tab."
      icon={<Bell size={19} />}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="reminders-form">
            Save reminders
          </Button>
        </>
      }
    >
      <RemindersForm onDone={onClose} />
    </Modal>
  );
}

/* ---------------- Health data import ---------------- */

function sampleHealthCsv(today: string): string {
  const d = (n: number) => addDays(today, -n);
  return [
    'date,activity,duration_min,energy,notes',
    `${d(1)},Running,32,4,Morning park loop`,
    `${d(2)},Cycling,45,4,Ride to the library`,
    `${d(3)},Yoga,20,3,`,
    `${d(5)},Swimming,30,5,Pool session`,
  ].join('\n');
}

function HealthImportBody({ onDone }: { onDone: () => void }) {
  const { state, dispatch, today } = useApp();
  const { toast } = useUI();
  const fileRef = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<ImportOutcome | null>(null);
  const [fileName, setFileName] = useState('');

  const onFile = async (file: File | undefined) => {
    setResult(null);
    if (!file) return;
    setFileName(file.name);
    try {
      const text = await readFileText(file, 2_000_000);
      setResult(parseHealthImport(text, state.activities, today));
    } catch (err) {
      setResult({ ok: false, error: err instanceof Error ? err.message : 'Could not read that file.' });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const apply = () => {
    if (!result?.ok || result.added.length === 0) return;
    const ids = result.added.map((a) => a.id);
    dispatch({ type: 'activity/importMany', activities: result.added });
    toast({
      message: `Imported ${ids.length} workout${ids.length === 1 ? '' : 's'}`,
      tone: 'success',
      actionLabel: 'Undo',
      duration: 8000,
      onAction: () => ids.forEach((id) => dispatch({ type: 'activity/delete', id })),
    });
    onDone();
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-2">
        Import workouts exported from a fitness app as <b>CSV</b> or <b>JSON</b>. Columns like <code className="rounded bg-surface-2 px-1">date</code>,{' '}
        <code className="rounded bg-surface-2 px-1">activity/type</code>, <code className="rounded bg-surface-2 px-1">minutes/duration</code> are recognised. Rows
        already in your history (same date, activity and minutes) are skipped.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" icon={<FileUp size={17} />} onClick={() => fileRef.current?.click()}>
          Choose file
        </Button>
        <Button variant="ghost" icon={<FileDown size={16} />} onClick={() => downloadText('fitstreak-health-sample.csv', sampleHealthCsv(today), 'text/csv')}>
          Sample CSV
        </Button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept=".csv,.json,text/csv,application/json"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => void onFile(e.target.files?.[0])}
      />

      {result && !result.ok && (
        <p role="alert" className="flex items-start gap-2 rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm font-medium text-danger-text">
          <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            {fileName && <b>{fileName}: </b>}
            {result.error} Nothing was imported.
          </span>
        </p>
      )}

      {result?.ok && (
        <div className="animate-fade-in space-y-3" aria-live="polite">
          <p className="text-sm font-semibold text-ink">{fileName}</p>
          <div className="grid grid-cols-3 gap-2">
            {[
              { label: 'New', value: result.added.length, tone: 'text-success-text' },
              { label: 'Duplicates', value: result.duplicates, tone: 'text-ink-2' },
              { label: 'Invalid', value: result.invalid.length, tone: result.invalid.length ? 'text-danger-text' : 'text-ink-2' },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl bg-surface-2 px-3 py-2.5 text-center">
                <p className={`tnum text-2xl font-extrabold ${s.tone}`}>{s.value}</p>
                <p className="text-[11px] font-semibold text-ink-3 uppercase">{s.label}</p>
              </div>
            ))}
          </div>
          {result.defaultedEnergy > 0 && (
            <p className="text-xs text-ink-3">
              {result.defaultedEnergy} row{result.defaultedEnergy === 1 ? '' : 's'} had no energy rating — they'll be saved as 3 · Steady (you can edit them later).
            </p>
          )}
          {result.invalid.length > 0 && (
            <ul className="max-h-32 space-y-1 overflow-y-auto rounded-2xl border border-line px-3 py-2 text-xs text-ink-2">
              {result.invalid.slice(0, 20).map((i) => (
                <li key={i.row}>
                  <b className="tnum">Row {i.row}:</b> {i.reason}
                </li>
              ))}
              {result.invalid.length > 20 && <li>…and {result.invalid.length - 20} more</li>}
            </ul>
          )}
          <Button variant="primary" block icon={<CheckCircle2 size={17} />} onClick={apply} disabled={result.added.length === 0}>
            {result.added.length ? `Import ${result.added.length} workout${result.added.length === 1 ? '' : 's'}` : 'Nothing new to import'}
          </Button>
        </div>
      )}
    </div>
  );
}

export function HealthImportModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Import health data" description="From any fitness app export — validated row by row." icon={<HeartPulse size={19} />} size="lg">
      <HealthImportBody onDone={onClose} />
    </Modal>
  );
}

/* ---------------- Optional cloud sync ---------------- */

const CODE_RE = /^[A-Z0-9]{6,12}$/;

function SyncBody({ onDone }: { onDone: () => void }) {
  const { state, dispatch, today } = useApp();
  const { toast } = useUI();
  const [busy, setBusy] = useState<'push' | 'pull' | null>(null);
  const [made, setMade] = useState<{ code: string; expiresAt: string } | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<AppState | null>(null);

  const offlineMsg = 'Sync server is not reachable. FitStreak still works fully offline — use Personal Data → Export JSON backup instead.';

  const push = async () => {
    setBusy('push');
    setError(null);
    try {
      setMade(await pushSync(createBackup(state)));
    } catch (err) {
      setError(err instanceof Error && err.message !== 'No API server available' ? err.message : offlineMsg);
    } finally {
      setBusy(null);
    }
  };

  const pull = async (e: FormEvent) => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (!CODE_RE.test(c)) {
      setError('Sync codes are 6–12 letters and numbers, e.g. K7Q2M9XA.');
      return;
    }
    setBusy('pull');
    setError(null);
    try {
      const { payload } = await pullSync(c);
      const parsed = parseBackup(payload, today);
      if (!parsed.ok) setError(parsed.error);
      else setPending(parsed.state);
    } catch (err) {
      setError(err instanceof Error && err.message !== 'No API server available' ? err.message : offlineMsg);
    } finally {
      setBusy(null);
    }
  };

  const apply = () => {
    if (!pending) return;
    const previous = state;
    dispatch({ type: 'state/replace', state: { ...pending, settings: { ...pending.settings, theme: state.settings.theme } } });
    toast({ message: 'Data synced to this device', tone: 'success', actionLabel: 'Undo', duration: 8000, onAction: () => dispatch({ type: 'state/replace', state: previous }) });
    onDone();
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-2">
        Totally optional — every feature works without it. Create a one-time code on this device, then enter it on another device within 24 hours. Codes are
        stored in server memory only and expire automatically.
      </p>
      <div className="rounded-2xl border border-line p-4">
        <p className="text-sm font-bold text-ink">Send from this device</p>
        {made ? (
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <span className="tnum rounded-xl bg-surface-2 px-3 py-2 font-mono text-xl font-bold tracking-[0.2em] text-ink">{made.code}</span>
            <Button
              variant="secondary"
              size="sm"
              icon={<Copy size={15} />}
              onClick={() => {
                void navigator.clipboard?.writeText(made.code).then(
                  () => toast({ message: 'Code copied', tone: 'success', duration: 2000 }),
                  () => toast({ message: 'Copy failed — select the code manually', tone: 'warning' }),
                );
              }}
            >
              Copy
            </Button>
            <span className="text-xs text-ink-3">Expires {new Date(made.expiresAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>
          </div>
        ) : (
          <Button variant="secondary" className="mt-2" icon={<CloudUpload size={17} />} onClick={() => void push()} disabled={busy !== null}>
            {busy === 'push' ? 'Creating…' : 'Create sync code'}
          </Button>
        )}
      </div>
      <form onSubmit={(e) => void pull(e)} noValidate className="rounded-2xl border border-line p-4">
        <label htmlFor="sync-code" className="text-sm font-bold text-ink">
          Receive on this device
        </label>
        <div className="mt-2 flex gap-2">
          <input
            id="sync-code"
            type="text"
            autoComplete="off"
            autoCapitalize="characters"
            maxLength={12}
            placeholder="Enter code"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setError(null);
            }}
            aria-describedby={describedBy('sync-code', error ?? undefined)}
            className="input tnum min-w-0 flex-1 font-mono tracking-widest uppercase"
          />
          <Button type="submit" variant="ink" icon={<CloudDownload size={17} />} disabled={busy !== null}>
            {busy === 'pull' ? 'Fetching…' : 'Fetch'}
          </Button>
        </div>
      </form>
      {error && <FieldError id="sync-code-error">{error}</FieldError>}
      {pending && (
        <div role="alertdialog" aria-labelledby="sync-confirm" className="animate-fade-in rounded-2xl border border-warning/40 bg-warning-soft px-4 py-3">
          <p id="sync-confirm" className="text-sm font-bold text-ink">
            Replace this device's data with {pending.activities.length} activities from the code?
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button variant="ink" size="sm" onClick={apply}>
              Replace my data
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setPending(null)}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

export function SyncModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} title="Cloud sync (optional)" description="Move your data between devices — no account required." icon={<CloudUpload size={19} />}>
      <SyncBody onDone={onClose} />
    </Modal>
  );
}
