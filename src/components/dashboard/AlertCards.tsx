import { CircleCheck, Info, Siren, TriangleAlert, Zap } from 'lucide-react';
import { useApp, useUI } from '../../state/context';
import { MOVE_PRESETS } from '../../lib/defaults';
import type { SmartAlert } from '../../lib/alerts';

const TONE = {
  danger: {
    wrap: 'border-danger/35 bg-danger-soft',
    icon: 'bg-danger text-white',
    label: 'High priority',
    Icon: Siren,
  },
  warning: {
    wrap: 'border-warning/40 bg-warning-soft',
    icon: 'bg-warning text-[#1f1400]',
    label: 'Heads up',
    Icon: TriangleAlert,
  },
  info: {
    wrap: 'border-info/25 bg-info-soft',
    icon: 'bg-info text-white',
    label: 'Insight',
    Icon: Info,
  },
  success: {
    wrap: 'border-accent/35 bg-success-soft',
    icon: 'bg-accent text-accent-ink',
    label: 'On track',
    Icon: CircleCheck,
  },
} as const;

export function AlertCards({ alerts }: { alerts: SmartAlert[] }) {
  const { openLog, navigate } = useUI();
  const { state, dispatch } = useApp();

  const run = (a: SmartAlert) => {
    if (!a.action) return;
    if (a.action.kind === 'log') openLog();
    else if (a.action.kind === 'history') navigate('/history', a.action.payload ? { type: a.action.payload } : undefined);
    else if (a.action.kind === 'goal') navigate('/profile');
    else if (a.action.kind === 'timer') {
      const preset = MOVE_PRESETS.find((p) => p.id === a.action?.payload) ?? MOVE_PRESETS[2];
      if (!state.moveTimer.running && state.moveTimer.accumulatedMs === 0) {
        dispatch({
          type: 'moveTimer/set',
          timer: {
            running: true,
            startedAt: Date.now(),
            accumulatedMs: 0,
            label: preset.label,
            activity: preset.activity,
            targetMin: preset.minutes,
            isBreak: preset.isBreak,
          },
        });
      }
      navigate('/timer');
    }
  };

  return (
    <section aria-labelledby="alerts-title" className="mt-5">
      <h2 id="alerts-title" className="sr-only">
        Smart alerts
      </h2>
      <ul className="stagger grid gap-3 md:grid-cols-3">
        {alerts.map((a) => {
          const t = TONE[a.tone];
          const Icon = a.id === 'energy' ? Zap : t.Icon;
          return (
            <li key={a.id} className={`flex flex-col rounded-[22px] border p-4 transition-colors duration-300 ${t.wrap}`} data-alert={a.id} data-tone={a.tone}>
              <div className="flex items-center gap-2.5">
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${t.icon}`}>
                  <Icon size={18} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10.5px] font-bold tracking-[0.08em] text-ink-3 uppercase">{t.label}</p>
                  <h3 className="truncate text-sm font-bold text-ink">{a.title}</h3>
                </div>
              </div>
              <p className="mt-3 text-[15px] leading-snug font-semibold text-ink" role={a.tone === 'danger' ? 'alert' : undefined}>
                {a.message}
              </p>
              {a.detail && <p className="mt-1.5 text-[13px] leading-snug text-ink-2">{a.detail}</p>}
              {a.action && (
                <div className="mt-auto pt-3">
                  <button
                    type="button"
                    onClick={() => run(a)}
                    className="inline-flex h-11 items-center rounded-xl bg-ink px-4 text-sm font-semibold text-surface transition hover:opacity-90 active:scale-[0.97] sm:h-10"
                  >
                    {a.action.label}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
