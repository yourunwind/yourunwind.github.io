import { Pencil, Trash2, Zap } from 'lucide-react';
import { relativeLabel } from '../lib/dates';
import { ENERGY_LABELS, type Activity } from '../lib/types';
import { ActivityBadge } from './ActivityIcon';

interface Props {
  a: Activity;
  today: string;
  onEdit: (a: Activity) => void;
  onDelete: (a: Activity) => void;
  showDate?: boolean;
}

export function ActivityRow({ a, today, onEdit, onDelete, showDate = true }: Props) {
  return (
    <div className="group flex items-center gap-3 rounded-2xl px-2 py-2.5 transition hover:bg-surface-2 sm:px-3">
      <ActivityBadge name={a.activity} size={42} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-2">
          <p className="truncate font-semibold text-ink">{a.activity}</p>
          {a.source === 'timer' && <span className="rounded-md bg-surface-3 px-1.5 text-[10px] font-bold text-ink-2 uppercase">Timer</span>}
          {a.source === 'import' && <span className="rounded-md bg-surface-3 px-1.5 text-[10px] font-bold text-ink-2 uppercase">Imported</span>}
        </div>
        <p className="truncate text-[13px] text-ink-3">
          {showDate && <span className="tnum">{relativeLabel(a.date, today)}</span>}
          {showDate && ' · '}
          <span className="inline-flex items-center gap-0.5">
            <Zap size={11} aria-hidden="true" /> {ENERGY_LABELS[a.energy]}
          </span>
          {a.notes && <> · {a.notes}</>}
        </p>
      </div>
      <p className="tnum shrink-0 text-right text-[15px] font-bold text-ink">
        {a.minutes}
        <span className="ml-0.5 text-xs font-medium text-ink-3">min</span>
      </p>
      <div className="flex shrink-0 items-center">
        <button
          type="button"
          onClick={() => onEdit(a)}
          aria-label={`Edit ${a.activity} on ${a.date}`}
          className="grid h-11 w-11 place-items-center rounded-xl text-ink-3 transition hover:bg-surface hover:text-ink sm:h-10 sm:w-10"
        >
          <Pencil size={17} />
        </button>
        <button
          type="button"
          onClick={() => onDelete(a)}
          aria-label={`Delete ${a.activity} on ${a.date}`}
          className="grid h-11 w-11 place-items-center rounded-xl text-ink-3 transition hover:bg-danger-soft hover:text-danger-text sm:h-10 sm:w-10"
        >
          <Trash2 size={17} />
        </button>
      </div>
    </div>
  );
}
