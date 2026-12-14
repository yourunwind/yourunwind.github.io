import { useEffect } from 'react';
import { CircleCheck, Info, TriangleAlert, X, CircleAlert } from 'lucide-react';
import type { ToastTone } from '../../state/context';

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
  actionLabel?: string;
  onAction?: () => void;
  duration: number;
}

const ICONS = {
  success: <CircleCheck size={18} className="text-accent" />,
  danger: <CircleAlert size={18} className="text-danger" />,
  warning: <TriangleAlert size={18} className="text-warning" />,
  info: <Info size={18} className="text-info-text" />,
};

function ToastView({ t, onDismiss }: { t: ToastItem; onDismiss: (id: number) => void }) {
  useEffect(() => {
    const id = window.setTimeout(() => onDismiss(t.id), t.duration);
    return () => window.clearTimeout(id);
  }, [t.id, t.duration, onDismiss]);
  return (
    <div
      role={t.tone === 'danger' ? 'alert' : 'status'}
      className="animate-toast-in pointer-events-auto relative w-full overflow-hidden rounded-2xl border border-white/10 bg-[#121815] text-white shadow-[0_18px_40px_-12px_rgb(0_0_0/0.55)] dark:bg-[#1f2823]"
    >
      <div className="flex items-center gap-3 py-3 pr-2 pl-4">
        <span className="shrink-0">{ICONS[t.tone]}</span>
        <p className="min-w-0 flex-1 text-sm leading-snug font-medium">{t.message}</p>
        {t.actionLabel && t.onAction && (
          <button
            type="button"
            onClick={() => {
              t.onAction?.();
              onDismiss(t.id);
            }}
            className="h-10 shrink-0 rounded-xl bg-white/10 px-3.5 text-sm font-bold text-[#7ee2a0] transition hover:bg-white/20"
          >
            {t.actionLabel}
          </button>
        )}
        <button
          type="button"
          aria-label="Dismiss notification"
          onClick={() => onDismiss(t.id)}
          className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-white/60 transition hover:bg-white/10 hover:text-white"
        >
          <X size={16} />
        </button>
      </div>
      <div
        className="absolute bottom-0 left-0 h-[3px] w-full origin-left bg-[#7ee2a0]/70"
        style={{ animation: `shrink ${t.duration}ms linear forwards` }}
        aria-hidden="true"
      />
    </div>
  );
}

export function ToastViewport({ toasts, onDismiss }: { toasts: ToastItem[]; onDismiss: (id: number) => void }) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(84px+env(safe-area-inset-bottom))] z-[70] flex flex-col items-center gap-2 px-3 lg:bottom-6 lg:left-auto lg:right-6 lg:w-[400px] lg:items-end lg:px-0"
    >
      {toasts.map((t) => (
        <div key={t.id} className="w-full max-w-[420px]">
          <ToastView t={t} onDismiss={onDismiss} />
        </div>
      ))}
    </div>
  );
}
