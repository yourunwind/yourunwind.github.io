import { useMemo, useState } from 'react';
import { ArrowLeftRight, FileDown, Footprints, Plus, RotateCcw, Search, TriangleAlert, X } from 'lucide-react';
import { useApp, useUI } from '../state/context';
import { addDays, formatLong, relativeLabel } from '../lib/dates';
import { filterActivities, isRangeInverted, round1, uniqueActivityTypes } from '../lib/metrics';
import { activitiesToCSV, csvFileName } from '../lib/csv';
import { downloadText } from '../lib/browser';
import { validateDate } from '../lib/validation';
import { ActivityRow } from '../components/ActivityRow';
import { DateField } from '../components/DateField';
import { Button } from '../components/ui/Button';
import { EmptyState, Field, PageHeader, Segmented } from '../components/ui/primitives';
import { useActivityActions } from '../hooks/useActivityActions';
import type { Activity } from '../lib/types';

type Preset = '7' | '30' | 'all' | 'custom';

function presetRange(p: Preset, today: string): { start: string; end: string } {
  if (p === '7') return { start: addDays(today, -6), end: today };
  if (p === '30') return { start: addDays(today, -29), end: today };
  return { start: '', end: '' };
}

export function History() {
  const { state, today } = useApp();
  const { query, openLog, toast } = useUI();
  const { remove, edit } = useActivityActions();

  const initial = useMemo(() => {
    const qp = (query.get('range') as Preset | null) ?? null;
    const qs = query.get('start') ?? '';
    const qe = query.get('end') ?? '';
    if (qs || qe) return { preset: 'custom' as Preset, start: qs, end: qe };
    if (qp === '7' || qp === '30') return { preset: qp, ...presetRange(qp, today) };
    return { preset: 'all' as Preset, start: '', end: '' };
  }, [query, today]);

  const [q, setQ] = useState(query.get('q') ?? '');
  const [type, setType] = useState(query.get('type') ?? 'all');
  const [preset, setPreset] = useState<Preset>(initial.preset);
  const [start, setStart] = useState(initial.start);
  const [end, setEnd] = useState(initial.end);

  const types = useMemo(() => uniqueActivityTypes(state.activities), [state.activities]);
  const startCheck = start ? validateDate(start, today, { label: 'Start date' }) : null;
  const endCheck = end ? validateDate(end, today, { label: 'End date' }) : null;
  const startOk = startCheck?.ok ? startCheck.value : null;
  const endOk = endCheck?.ok ? endCheck.value : null;
  const inverted = isRangeInverted(startOk, endOk);

  const results = useMemo(
    () => filterActivities(state.activities, { query: q, type, start: startOk, end: endOk }),
    [state.activities, q, type, startOk, endOk],
  );
  const total = results.reduce((s, a) => s + a.minutes, 0);
  const avgEnergy = results.length ? round1(results.reduce((s, a) => s + a.energy, 0) / results.length) : null;

  const groups = useMemo(() => {
    const map = new Map<string, Activity[]>();
    for (const a of results) map.set(a.date, [...(map.get(a.date) ?? []), a]);
    return [...map.entries()];
  }, [results]);

  const choosePreset = (p: Preset) => {
    setPreset(p);
    if (p !== 'custom') {
      const r = presetRange(p, today);
      setStart(r.start);
      setEnd(r.end);
    }
  };

  const swap = () => {
    setStart(end);
    setEnd(start);
    toast({ message: 'Dates swapped', tone: 'success', duration: 2500 });
  };

  const reset = () => {
    setQ('');
    setType('all');
    choosePreset('all');
  };

  const exportCsv = () => {
    downloadText(csvFileName(today), activitiesToCSV(results), 'text/csv');
    toast({ message: `Exported ${results.length} entr${results.length === 1 ? 'y' : 'ies'} to CSV`, tone: 'success' });
  };

  const filtersActive = q !== '' || type !== 'all' || start !== '' || end !== '';

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Activity History"
        subtitle={`${state.activities.length} sessions saved in this browser · newest first`}
        actions={
          <>
            <Button variant="secondary" icon={<FileDown size={17} />} onClick={exportCsv} disabled={results.length === 0}>
              Export CSV
            </Button>
            <Button variant="primary" icon={<Plus size={18} strokeWidth={2.6} />} onClick={() => openLog()} className="hidden sm:inline-flex">
              Log activity
            </Button>
          </>
        }
      />

      <section className="card card-pad" aria-label="Search and filters">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_220px]">
          <div className="relative">
            <label htmlFor="hist-search" className="sr-only">
              Search activities and notes
            </label>
            <Search size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3" aria-hidden="true" />
            <input
              id="hist-search"
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search activity or notes… (e.g. football, lake)"
              className="input pr-11 pl-10"
              autoComplete="off"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ('')}
                aria-label="Clear search"
                className="absolute top-0 right-0 grid h-11 w-11 place-items-center text-ink-3 hover:text-ink"
              >
                <X size={16} />
              </button>
            )}
          </div>
          <div>
            <label htmlFor="hist-type" className="sr-only">
              Category
            </label>
            <select id="hist-type" value={type} onChange={(e) => setType(e.target.value)} className="input appearance-none bg-[length:16px] bg-[right_14px_center] bg-no-repeat pr-10" style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%2366716a' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }}>
              <option value="all">All categories</option>
              {types.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
              {type !== 'all' && !types.includes(type) && <option value={type}>{type}</option>}
            </select>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Segmented<Preset>
            label="Date range"
            value={preset}
            onChange={choosePreset}
            options={[
              { value: '7', label: 'Last 7 days' },
              { value: '30', label: 'Last 30 days' },
              { value: 'all', label: 'All time' },
              { value: 'custom', label: 'Custom' },
            ]}
          />
          {filtersActive && (
            <Button variant="ghost" size="sm" icon={<RotateCcw size={15} />} onClick={reset}>
              Reset
            </Button>
          )}
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field id="hist-start" label="Start date" error={startCheck && !startCheck.ok ? startCheck.error : undefined}>
            <DateField
              id="hist-start"
              label="Start date"
              value={start}
              onChange={(v) => {
                setStart(v);
                setPreset('custom');
              }}
              today={today}
              quick={false}
              error={startCheck && !startCheck.ok ? startCheck.error : undefined}
            />
          </Field>
          <Field id="hist-end" label="End date" error={endCheck && !endCheck.ok ? endCheck.error : undefined}>
            <DateField
              id="hist-end"
              label="End date"
              value={end}
              onChange={(v) => {
                setEnd(v);
                setPreset('custom');
              }}
              today={today}
              quick={false}
              error={endCheck && !endCheck.ok ? endCheck.error : undefined}
            />
          </Field>
        </div>

        {inverted && (
          <div role="alert" className="animate-fade-in mt-3 flex flex-wrap items-center gap-3 rounded-2xl border border-warning/40 bg-warning-soft px-4 py-3">
            <TriangleAlert size={18} className="shrink-0 text-warning-text" aria-hidden="true" />
            <p className="min-w-0 flex-1 text-sm font-medium text-ink">
              Start date ({startOk}) is after end date ({endOk}), so nothing can match.
            </p>
            <Button variant="ink" size="sm" icon={<ArrowLeftRight size={15} />} onClick={swap}>
              Swap dates
            </Button>
          </div>
        )}
      </section>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 px-1" aria-live="polite">
        <p className="tnum text-sm text-ink-2">
          <span className="font-bold text-ink">{results.length}</span> session{results.length === 1 ? '' : 's'} ·{' '}
          <span className="font-bold text-ink">{total}</span> min
          {avgEnergy !== null && <> · avg energy {avgEnergy.toFixed(1)}/5</>}
        </p>
        {filtersActive && <p className="text-xs text-ink-3">Filtered view — export includes only these rows</p>}
      </div>

      <section className="mt-3 space-y-3" aria-label="Activity list">
        {groups.length === 0 ? (
          <EmptyState
            icon={<Footprints size={24} />}
            title={state.activities.length === 0 ? 'No activities yet' : 'No matches'}
            body={
              state.activities.length === 0
                ? 'Log your first session — it will be saved in this browser automatically.'
                : 'Try a different search, category or date range.'
            }
            action={
              state.activities.length === 0 ? (
                <Button variant="primary" size="sm" icon={<Plus size={16} />} onClick={() => openLog()}>
                  Log activity
                </Button>
              ) : (
                <Button variant="secondary" size="sm" icon={<RotateCcw size={15} />} onClick={reset}>
                  Reset filters
                </Button>
              )
            }
          />
        ) : (
          groups.map(([date, items]) => (
            <div key={date} className="card overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-line bg-surface-2/60 px-4 py-2.5 sm:px-5">
                <p className="text-sm font-bold text-ink">
                  {relativeLabel(date, today)}
                  <span className="ml-2 font-medium text-ink-3">{formatLong(date)}</span>
                </p>
                <p className="tnum text-xs font-semibold text-ink-2">{items.reduce((s, a) => s + a.minutes, 0)} min</p>
              </div>
              <div className="divide-y divide-line px-2 py-1 sm:px-2">
                {items.map((a) => (
                  <ActivityRow key={a.id} a={a} today={today} onEdit={edit} onDelete={remove} showDate={false} />
                ))}
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
