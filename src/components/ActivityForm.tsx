import { useRef, useState, type FormEvent } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { useApp, useUI, type ActivityPrefill } from '../state/context';
import { uid } from '../lib/ids';
import { ENERGY_LABELS, PRESET_ACTIVITIES, type Activity, type Energy } from '../lib/types';
import { validateActivityForm, type ActivityField, type ActivityFormInput, type FieldErrors } from '../lib/validation';
import { formatShort } from '../lib/dates';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';
import { Field } from './ui/primitives';
import { describedBy } from './ui/aria';
import { DateField } from './DateField';
import { ActivityIcon } from './ActivityIcon';

const QUICK_MINUTES = [15, 20, 30, 45, 60];
const ENERGY_COLORS: Record<Energy, string> = {
  1: '#ef4444',
  2: '#f97316',
  3: '#eab308',
  4: '#84cc16',
  5: '#22c55e',
};
const FIELD_ORDER: ActivityField[] = ['date', 'activity', 'minutes', 'energy', 'notes'];

function initialInput(today: string, editing: Activity | null, prefill?: ActivityPrefill): ActivityFormInput {
  if (editing) {
    const preset = (PRESET_ACTIVITIES as readonly string[]).includes(editing.activity);
    return {
      date: editing.date,
      activity: preset ? editing.activity : '',
      customActivity: preset ? '' : editing.activity,
      minutes: String(editing.minutes),
      energy: editing.energy,
      notes: editing.notes,
    };
  }
  const act = prefill?.activity ?? '';
  const preset = (PRESET_ACTIVITIES as readonly string[]).includes(act);
  return {
    date: prefill?.date ?? today,
    activity: preset ? act : '',
    customActivity: preset ? '' : act,
    minutes: prefill?.minutes !== undefined ? String(prefill.minutes) : '',
    energy: null,
    notes: prefill?.notes ?? '',
  };
}

function EnergyBars({ level, active }: { level: Energy; active: boolean }) {
  return (
    <svg width="26" height="16" viewBox="0 0 26 16" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <rect
          key={i}
          x={i * 5.4}
          y={12 - i * 2.6}
          width="3.6"
          height={4 + i * 2.6}
          rx="1.2"
          fill={i < level ? ENERGY_COLORS[level] : 'currentColor'}
          opacity={i < level ? 1 : active ? 0.35 : 0.18}
        />
      ))}
    </svg>
  );
}

interface FormProps {
  today: string;
  editing: Activity | null;
  prefill?: ActivityPrefill;
  onDone: () => void;
}

function ActivityFormBody({ today, editing, prefill, onDone }: FormProps) {
  const { dispatch } = useApp();
  const { toast } = useUI();
  const [input, setInput] = useState<ActivityFormInput>(() => initialInput(today, editing, prefill));
  const [errors, setErrors] = useState<FieldErrors<ActivityField>>({});
  const [submitted, setSubmitted] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const update = (patch: Partial<ActivityFormInput>) => {
    const next = { ...input, ...patch };
    setInput(next);
    if (submitted) {
      const res = validateActivityForm(next, today);
      setErrors(res.ok ? {} : res.errors);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const res = validateActivityForm(input, today);
    if (!res.ok) {
      setErrors(res.errors);
      const first = FIELD_ORDER.find((f) => res.errors[f]);
      window.requestAnimationFrame(() => {
        const el = formRef.current?.querySelector<HTMLElement>(`[data-field="${first}"]`);
        el?.focus();
        el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      });
      return;
    }
    const v = res.value;
    if (editing) {
      dispatch({ type: 'activity/update', activity: { ...editing, ...v } });
      toast({ message: `Updated ${v.activity} · ${v.minutes} min`, tone: 'success' });
    } else {
      const activity: Activity = {
        id: uid('act'),
        ...v,
        createdAt: Date.now(),
        source: prefill?.source ?? 'manual',
      };
      dispatch({ type: 'activity/add', activity });
      prefill?.onSaved?.(activity);
      toast({
        message: `Logged ${v.minutes} min of ${v.activity}${v.date === today ? ' today' : ` on ${formatShort(v.date)}`} 🎉`,
        tone: 'success',
      });
    }
    onDone();
  };

  const errorCount = Object.keys(errors).length;
  const notesLen = input.notes.length;

  return (
    <form ref={formRef} id="activity-form" onSubmit={submit} noValidate className="space-y-5">
      {errorCount > 0 && (
        <div role="alert" className="animate-fade-in rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm font-medium text-danger-text">
          Please fix {errorCount} field{errorCount === 1 ? '' : 's'} below — nothing has been saved yet.
        </div>
      )}

      <Field id="act-date" label="Date" error={errors.date}>
        <div data-field="date" tabIndex={-1} className="outline-none">
          <DateField id="act-date" value={input.date} onChange={(date) => update({ date })} today={today} error={errors.date} />
        </div>
      </Field>

      <Field id="act-type" label="Activity" error={errors.activity} as="fieldset">
        <div
          role="radiogroup"
          aria-labelledby="act-type-label"
          aria-describedby={describedBy('act-type', errors.activity)}
          className="flex flex-wrap gap-2"
          data-field="activity"
          tabIndex={-1}
        >
          {PRESET_ACTIVITIES.map((p) => {
            const active = input.activity === p && input.customActivity.trim() === '';
            return (
              <button
                key={p}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => update({ activity: p, customActivity: '' })}
                className="chip"
              >
                <ActivityIcon name={p} size={16} />
                {p}
              </button>
            );
          })}
        </div>
        <div className="mt-2.5">
          <label htmlFor="act-custom" className="sr-only">
            Custom activity
          </label>
          <div className="relative">
            <input
              id="act-custom"
              type="text"
              maxLength={60}
              placeholder="…or type a custom activity (e.g. Skipping rope)"
              value={input.customActivity}
              onChange={(e) => update({ customActivity: e.target.value, activity: e.target.value ? '' : input.activity })}
              aria-invalid={errors.activity && input.customActivity ? true : undefined}
              aria-describedby={describedBy('act-type', errors.activity)}
              className="input pr-16"
            />
            <span className="tnum pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-xs text-ink-3">
              {input.customActivity.trim().length}/40
            </span>
          </div>
        </div>
      </Field>

      <Field id="act-minutes" label="Active minutes" error={errors.minutes} hint="Whole minutes from 1 to 1440.">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative sm:w-40">
            <input
              id="act-minutes"
              data-field="minutes"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="e.g. 30"
              value={input.minutes}
              onChange={(e) => update({ minutes: e.target.value })}
              aria-invalid={errors.minutes ? true : undefined}
              aria-describedby={describedBy('act-minutes', errors.minutes, true)}
              className="input tnum pr-12 text-lg font-semibold"
            />
            <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-ink-3">min</span>
          </div>
          <div className="flex flex-wrap gap-1.5" aria-label="Quick fill minutes">
            {QUICK_MINUTES.map((m) => (
              <button
                key={m}
                type="button"
                className="chip tnum min-w-[52px] justify-center px-3"
                aria-pressed={input.minutes === String(m)}
                onClick={() => update({ minutes: String(m) })}
              >
                {m}m
              </button>
            ))}
          </div>
        </div>
      </Field>

      <Field id="act-energy" label="Energy after" error={errors.energy} as="fieldset">
        <div
          role="radiogroup"
          aria-labelledby="act-energy-label"
          aria-describedby={describedBy('act-energy', errors.energy)}
          className="grid grid-cols-5 gap-1.5 sm:gap-2"
          data-field="energy"
          tabIndex={-1}
        >
          {([1, 2, 3, 4, 5] as Energy[]).map((lvl) => {
            const active = input.energy === lvl;
            return (
              <button
                key={lvl}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={`${lvl} — ${ENERGY_LABELS[lvl]}`}
                onClick={() => update({ energy: lvl })}
                className={`flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-2xl border px-1 text-ink-2 transition-all duration-200 active:scale-[0.96] ${
                  active ? 'border-transparent bg-ink text-surface shadow-lg' : 'border-line bg-surface hover:border-line-strong'
                }`}
              >
                <EnergyBars level={lvl} active={active} />
                <span className="text-[11.5px] leading-none font-semibold sm:text-xs">{ENERGY_LABELS[lvl]}</span>
              </button>
            );
          })}
        </div>
      </Field>

      <Field id="act-notes" label={<>Notes <span className="font-normal text-ink-3">(optional)</span></>} error={errors.notes} counter={`${notesLen}/140`}>
        <textarea
          id="act-notes"
          data-field="notes"
          rows={2}
          value={input.notes}
          onChange={(e) => update({ notes: e.target.value })}
          placeholder="How did it go? Where? With whom?"
          aria-invalid={errors.notes ? true : undefined}
          aria-describedby={describedBy('act-notes', errors.notes)}
          className="input h-auto min-h-[76px] resize-none py-2.5 leading-relaxed"
        />
      </Field>
    </form>
  );
}

export function ActivityFormModal({
  open,
  onClose,
  editing,
  prefill,
  formKey,
}: {
  open: boolean;
  onClose: () => void;
  editing: Activity | null;
  prefill?: ActivityPrefill;
  formKey: number;
}) {
  const { today } = useApp();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit activity' : 'Log activity'}
      description={editing ? 'Changes recalculate your dashboard instantly.' : 'Every minute of movement counts toward your weekly goal.'}
      icon={editing ? <Pencil size={19} /> : <Plus size={20} strokeWidth={2.6} />}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" form="activity-form" className="min-w-[140px]">
            {editing ? 'Save changes' : 'Save activity'}
          </Button>
        </>
      }
    >
      <ActivityFormBody key={formKey} today={today} editing={editing} prefill={prefill} onDone={onClose} />
    </Modal>
  );
}
