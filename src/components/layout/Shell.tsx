import { useState, useSyncExternalStore, type ReactNode } from 'react';
import {
  Bell,
  CloudUpload,
  Droplets,
  Ellipsis,
  Flame,
  Footprints,
  GraduationCap,
  Moon,
  PersonStanding,
  Plus,
  Smartphone,
  Sun,
  Timer as TimerIcon,
  type LucideIcon,
} from 'lucide-react';
import { useApp, useUI, type Route } from '../../state/context';
import { useNow } from '../../hooks/useClock';
import { elapsedMs, formatClock, phaseDurationMs } from '../../lib/study';
import { getReminderDue, nextReminder, REMINDER_LABELS, subscribeReminderDue, type ReminderKey } from '../../lib/reminderClock';
import { currentStreak } from '../../lib/metrics';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import { MOBILE_PRIMARY, NAV_ITEMS, navItem } from './nav';

const LOGO_URL = `url("${import.meta.env.BASE_URL}logo-mask.png")`;
/** The FitStreak mark is a white-on-transparent PNG used as a mask, so it takes the brand gradient. */
const LOGO_MASK = {
  maskImage: LOGO_URL,
  WebkitMaskImage: LOGO_URL,
  maskSize: 'contain',
  WebkitMaskSize: 'contain',
  maskRepeat: 'no-repeat',
  WebkitMaskRepeat: 'no-repeat',
  maskPosition: 'center',
  WebkitMaskPosition: 'center',
} as const;

function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-[#0b1210] shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)] dark:bg-[#16201a]">
        <span className="h-[26px] w-[26px] bg-[linear-gradient(135deg,#22c55e,#a3e635)]" style={LOGO_MASK} aria-hidden="true" />
      </span>
      {!compact && (
        <span className="leading-none">
          <span className="block text-[17px] font-extrabold tracking-[-0.03em] text-ink">FitStreak</span>
          <span className="block text-[11px] font-medium text-ink-3">Move · Focus · Recover</span>
        </span>
      )}
      {compact && <span className="text-[17px] font-extrabold tracking-[-0.03em] text-ink">FitStreak</span>}
    </div>
  );
}

/** Movement Timer: counts down to its target if it has one, otherwise counts up. */
function useTimerDisplay() {
  const { state } = useApp();
  const t = state.moveTimer;
  const now = useNow(t.running, 1000);
  const ms = elapsedMs(t, now);
  const target = t.targetMin ? t.targetMin * 60_000 : null;
  const countdown = target !== null && ms < target;
  return {
    active: t.running || ms > 0,
    running: t.running,
    text: formatClock(countdown ? target - ms : ms),
    countdown,
    label: t.label,
  };
}

/** Study timer: time left in the current phase (elapsed for the stopwatch). */
function useStudyDisplay() {
  const { state } = useApp();
  const t = state.studyTimer;
  const now = useNow(t.running, 1000);
  const elapsed = elapsedMs(t, now);
  const stopwatch = t.mode === 'stopwatch';
  const ms = stopwatch ? elapsed : Math.max(0, phaseDurationMs(t, t.phase) - elapsed);
  return {
    active: t.running || t.accumulatedMs > 0,
    running: t.running,
    text: formatClock(ms),
    phase: t.phase === 'break' ? 'Break' : 'Focus',
    stopwatch,
    subject: t.subject,
  };
}

const REMINDER_ICONS: Record<ReminderKey, LucideIcon> = {
  hydration: Droplets,
  movement: Footprints,
  posture: PersonStanding,
  sleep: Moon,
};

/** Countdown to the next reminder that is switched on. */
function useReminderCountdown() {
  const due = useSyncExternalStore(subscribeReminderDue, getReminderDue);
  const next = nextReminder(due);
  const now = useNow(next !== null, 1000);
  if (!next) return null;
  return { key: next.key, label: REMINDER_LABELS[next.key], text: formatClock(Math.max(0, next.at - now)) };
}

const pillClass =
  'inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-[13px] font-semibold text-ink transition hover:border-line-strong sm:h-9';

/**
 * Live countdowns shown in the header on every page: study timer, movement
 * timer and the next reminder. `max` limits how many fit (1 on phones).
 */
function StatusPills({ max = 3 }: { max?: number }) {
  const { navigate, openModal } = useUI();
  const study = useStudyDisplay();
  const move = useTimerDisplay();
  const reminder = useReminderCountdown();

  const items: { key: string; rank: number; node: ReactNode }[] = [];
  if (study.active) {
    items.push({
      key: 'study',
      rank: study.running ? 0 : 2,
      node: (
        <button
          type="button"
          onClick={() => navigate('/study')}
          className={pillClass}
          aria-label={`Study timer ${study.running ? 'running' : 'paused'}: ${study.phase.toLowerCase()} ${study.text} ${study.stopwatch ? 'elapsed' : 'left'}. Open Study Zone.`}
          title={`${study.phase} · ${study.subject}`}
        >
          <span className={`h-2 w-2 rounded-full ${study.running ? 'live-dot bg-sleep' : 'bg-ink-3'}`} aria-hidden="true" />
          <GraduationCap size={15} className="text-ink-2" aria-hidden="true" />
          <span className="tnum">{study.text}</span>
        </button>
      ),
    });
  }
  if (move.active) {
    items.push({
      key: 'move',
      rank: move.running ? 1 : 3,
      node: (
        <button
          type="button"
          onClick={() => navigate('/timer')}
          className={pillClass}
          aria-label={`${move.label} timer ${move.running ? 'running' : 'paused'}: ${move.text} ${move.countdown ? 'left' : 'elapsed'}. Open Movement Timer.`}
          title={move.label}
        >
          <span className={`h-2 w-2 rounded-full ${move.running ? 'live-dot bg-danger' : 'bg-ink-3'}`} aria-hidden="true" />
          <TimerIcon size={15} className="text-ink-2" aria-hidden="true" />
          <span className="tnum">{move.text}</span>
        </button>
      ),
    });
  }
  if (reminder) {
    const Icon = REMINDER_ICONS[reminder.key];
    items.push({
      key: 'reminder',
      rank: 4,
      node: (
        <button
          type="button"
          onClick={() => openModal('reminders')}
          className={pillClass}
          aria-label={`Next reminder: ${reminder.label} in ${reminder.text}. Open reminders.`}
          title={`Next: ${reminder.label}`}
        >
          <Icon size={15} className="text-accent-text" aria-hidden="true" />
          <span className="tnum">{reminder.text}</span>
        </button>
      ),
    });
  }
  if (!items.length) return null;
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      {items
        .sort((a, b) => a.rank - b.rank)
        .slice(0, max)
        .map((i) => (
          <span key={i.key} className="contents">
            {i.node}
          </span>
        ))}
    </div>
  );
}

function ThemeButton({ className = '' }: { className?: string }) {
  const { state, dispatch } = useApp();
  const dark = state.settings.theme === 'dark';
  return (
    <button
      type="button"
      onClick={() => dispatch({ type: 'settings/update', patch: { theme: dark ? 'light' : 'dark' } })}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={dark ? 'Light mode' : 'Dark mode'}
      className={`grid h-11 w-11 place-items-center rounded-xl text-ink-2 transition hover:bg-surface-2 hover:text-ink ${className}`}
    >
      <span className="transition-transform duration-500 ease-[var(--ease-spring)]" style={{ transform: dark ? 'rotate(0deg)' : 'rotate(-90deg)' }}>
        {dark ? <Sun size={20} /> : <Moon size={20} />}
      </span>
    </button>
  );
}

function Sidebar({ route }: { route: Route }) {
  const { state, today } = useApp();
  const { navigate } = useUI();
  const timer = useTimerDisplay();
  const study = useStudyDisplay();
  const streak = currentStreak(state.activities, today);
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[264px] flex-col border-r border-line bg-surface/80 px-4 py-5 backdrop-blur-xl lg:flex">
      <div className="px-2">
        <Logo />
      </div>
      <nav aria-label="Main" className="mt-7 flex-1 overflow-y-auto">
        <ul className="space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const active = item.route === route;
            const Icon = item.icon;
            return (
              <li key={item.route}>
                <a
                  href={`#${item.route}`}
                  aria-current={active ? 'page' : undefined}
                  className={`group relative flex h-11 items-center gap-3 rounded-xl px-3 text-[14.5px] font-semibold transition-all duration-200 ${
                    active ? 'bg-surface-2 text-ink' : 'text-ink-3 hover:bg-surface-2/70 hover:text-ink'
                  }`}
                >
                  <span
                    className={`absolute top-2.5 left-0 h-6 w-[3px] rounded-r-full bg-accent transition-all duration-300 ${active ? 'opacity-100' : 'scale-y-0 opacity-0'}`}
                    aria-hidden="true"
                  />
                  <Icon size={19} className={active ? 'text-accent-text' : 'text-ink-3 group-hover:text-ink-2'} aria-hidden="true" />
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.route === '/timer' && timer.active && (
                    <span className="tnum flex items-center gap-1.5 text-xs text-ink-2">
                      <span className={`h-1.5 w-1.5 rounded-full ${timer.running ? 'live-dot bg-danger' : 'bg-ink-3'}`} />
                      {timer.text}
                    </span>
                  )}
                  {item.route === '/study' && study.active && (
                    <span className="tnum flex items-center gap-1.5 text-xs text-ink-2">
                      <span className={`h-1.5 w-1.5 rounded-full ${study.running ? 'live-dot bg-sleep' : 'bg-ink-3'}`} />
                      {study.text}
                    </span>
                  )}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
      <button
        type="button"
        onClick={() => navigate('/milestones')}
        className="mt-4 flex items-center gap-3 rounded-2xl border border-line bg-surface-2 p-3 text-left transition hover:border-line-strong"
      >
        <span className="grid h-10 w-10 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--flame)_16%,transparent)] text-flame">
          <Flame size={20} aria-hidden="true" />
        </span>
        <span className="min-w-0">
          <span className="tnum block text-sm font-bold text-ink">{streak}-day streak</span>
          <span className="block truncate text-xs text-ink-3">{streak > 0 ? 'Keep it alive today' : 'Log today to start one'}</span>
        </span>
      </button>
      <p className="mt-3 px-2 text-[11px] leading-relaxed text-ink-3">
        Your data stays in this browser. No account needed.
      </p>
    </aside>
  );
}

function DesktopHeader({ route }: { route: Route }) {
  const { openLog, openModal } = useUI();
  const item = navItem(route);
  return (
    <header className="sticky top-0 z-20 hidden h-16 items-center justify-between gap-4 border-b border-line bg-bg/80 px-8 backdrop-blur-xl lg:flex">
      <p className="truncate text-sm font-medium text-ink-3">
        <span className="text-ink-2">{item.label}</span> <span className="mx-1.5">·</span> {item.description}
      </p>
      <div className="flex items-center gap-1.5">
        <span className="mr-1">
          <StatusPills />
        </span>
        <button
          type="button"
          onClick={() => openModal('reminders')}
          aria-label="Reminders"
          title="Reminders"
          className="grid h-11 w-11 place-items-center rounded-xl text-ink-2 transition hover:bg-surface-2 hover:text-ink"
        >
          <Bell size={20} />
        </button>
        <ThemeButton />
        <Button variant="primary" icon={<Plus size={18} strokeWidth={2.6} />} onClick={() => openLog()} className="ml-1.5">
          Log activity
        </Button>
      </div>
    </header>
  );
}

function MobileTopBar() {
  const { openLog } = useUI();
  return (
    <header className="sticky top-0 z-40 flex h-16 items-center justify-between gap-2 border-b border-line bg-bg/85 px-4 backdrop-blur-xl lg:hidden">
      <a href="#/" aria-label="FitStreak home">
        <Logo compact />
      </a>
      <div className="flex min-w-0 items-center gap-1">
        <StatusPills max={1} />
        <ThemeButton />
        <Button variant="primary" size="md" className="px-3.5" icon={<Plus size={18} strokeWidth={2.6} />} onClick={() => openLog()}>
          Log
        </Button>
      </div>
    </header>
  );
}

function BottomNav({ route, onMore }: { route: Route; onMore: () => void }) {
  const timer = useTimerDisplay();
  const study = useStudyDisplay();
  const inMore = !MOBILE_PRIMARY.includes(route);
  return (
    <nav
      aria-label="Primary"
      className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/90 backdrop-blur-xl lg:hidden"
    >
      <ul className="mx-auto grid h-[68px] max-w-lg grid-cols-5 px-1.5">
        {MOBILE_PRIMARY.map((r) => {
          const item = navItem(r);
          const Icon = item.icon;
          const active = route === r;
          return (
            <li key={r} className="flex">
              <a
                href={`#${r}`}
                aria-current={active ? 'page' : undefined}
                className="relative flex flex-1 flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-semibold transition-colors"
              >
                <span
                  className={`relative grid h-8 w-14 place-items-center rounded-full transition-all duration-300 ${active ? 'bg-accent-soft text-accent-text' : 'text-ink-3'}`}
                >
                  <Icon size={21} strokeWidth={active ? 2.4 : 2} aria-hidden="true" />
                  {r === '/timer' && timer.running && (
                    <span className="live-dot absolute top-0.5 right-3 h-2 w-2 rounded-full bg-danger" aria-hidden="true" />
                  )}
                  {r === '/study' && study.running && (
                    <span className="live-dot absolute top-0.5 right-3 h-2 w-2 rounded-full bg-sleep" aria-hidden="true" />
                  )}
                </span>
                <span className={active ? 'text-ink' : 'text-ink-3'}>{item.short}</span>
              </a>
            </li>
          );
        })}
        <li className="flex">
          <button
            type="button"
            onClick={onMore}
            aria-haspopup="dialog"
            className="relative flex flex-1 flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-semibold"
          >
            <span className={`grid h-8 w-14 place-items-center rounded-full transition-all duration-300 ${inMore ? 'bg-accent-soft text-accent-text' : 'text-ink-3'}`}>
              <Ellipsis size={22} aria-hidden="true" />
            </span>
            <span className={inMore ? 'text-ink' : 'text-ink-3'}>More</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}

function MoreSheet({ open, onClose, route }: { open: boolean; onClose: () => void; route: Route }) {
  const { navigate, openModal } = useUI();
  const rest = NAV_ITEMS.filter((n) => !MOBILE_PRIMARY.includes(n.route));
  const go = (r: Route) => {
    onClose();
    navigate(r);
  };
  const modal = (k: 'reminders' | 'import' | 'sync') => {
    onClose();
    window.setTimeout(() => openModal(k), 220);
  };
  return (
    <Modal open={open} onClose={onClose} title="More" description="Wellness tools, milestones and your data">
      <ul className="grid grid-cols-2 gap-2.5">
        {rest.map((item) => {
          const Icon = item.icon;
          const active = item.route === route;
          return (
            <li key={item.route}>
              <button
                type="button"
                onClick={() => go(item.route)}
                className={`flex h-full min-h-[92px] w-full flex-col items-start gap-2 rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${
                  active ? 'border-accent bg-accent-soft' : 'border-line bg-surface-2 hover:border-line-strong'
                }`}
              >
                <Icon size={21} className="text-accent-text" aria-hidden="true" />
                <span>
                  <span className="block text-sm font-bold text-ink">{item.label}</span>
                  <span className="block text-xs leading-snug text-ink-3">{item.description}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <div className="mt-4 space-y-2">
        <p className="eyebrow">Optional extras</p>
        {[
          { k: 'reminders' as const, icon: <Bell size={19} />, label: 'Reminders', body: 'Hydration, movement, posture & sleep nudges' },
          { k: 'import' as const, icon: <Smartphone size={19} />, label: 'Import health data', body: 'CSV / JSON workouts with duplicate check' },
          { k: 'sync' as const, icon: <CloudUpload size={19} />, label: 'Cloud sync (optional)', body: 'Move data between devices with a code' },
        ].map((x) => (
          <button
            key={x.k}
            type="button"
            onClick={() => modal(x.k)}
            className="flex min-h-14 w-full items-center gap-3 rounded-2xl border border-line px-3.5 py-2.5 text-left transition hover:bg-surface-2"
          >
            <span className="text-ink-2">{x.icon}</span>
            <span className="min-w-0">
              <span className="block text-sm font-semibold text-ink">{x.label}</span>
              <span className="block truncate text-xs text-ink-3">{x.body}</span>
            </span>
          </button>
        ))}
      </div>
    </Modal>
  );
}

export function Shell({ route, children }: { route: Route; children: ReactNode }) {
  const [moreOpen, setMoreOpen] = useState(false);
  return (
    <div className="min-h-dvh">
      <a
        href="#main"
        className="sr-only-focusable fixed top-2 left-2 z-[80] rounded-xl bg-ink px-4 py-2.5 text-sm font-semibold text-surface"
      >
        Skip to content
      </a>
      <Sidebar route={route} />
      <div className="lg:pl-[264px]">
        <MobileTopBar />
        <DesktopHeader route={route} />
        <main
          id="main"
          tabIndex={-1}
          className="mx-auto w-full max-w-[1240px] px-4 pt-5 pb-[calc(96px+env(safe-area-inset-bottom))] outline-none sm:px-6 lg:px-8 lg:pt-7 lg:pb-12"
        >
          {children}
        </main>
      </div>
      <BottomNav route={route} onMore={() => setMoreOpen(true)} />
      <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} route={route} />
    </div>
  );
}
