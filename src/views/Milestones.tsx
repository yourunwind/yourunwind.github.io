import { useMemo } from 'react';
import {
  Award,
  Brain,
  Check,
  Clock,
  Coffee,
  Compass,
  Droplet,
  Flame,
  Footprints,
  HandHeart,
  Lock,
  Medal,
  Star,
  Target,
  Trophy,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useApp } from '../state/context';
import { TIERS, communityCredits, computeBadges, tierFor, type Badge } from '../lib/badges';
import { currentStreak, lifetimeStats } from '../lib/metrics';
import { AnimatedNumber, PageHeader, ProgressBar, SectionTitle } from '../components/ui/primitives';

const ICONS: Record<Badge['icon'], LucideIcon> = {
  footprints: Footprints,
  flame: Flame,
  trophy: Trophy,
  clock: Clock,
  compass: Compass,
  coffee: Coffee,
  droplet: Droplet,
  brain: Brain,
  zap: Zap,
  target: Target,
  medal: Medal,
  star: Star,
};

export function Milestones() {
  const { state, today } = useApp();
  const life = useMemo(() => lifetimeStats(state.activities), [state.activities]);
  const tier = tierFor(life.totalHours);
  const credits = communityCredits(state);
  const badges = useMemo(() => computeBadges(state, today), [state, today]);
  const unlocked = badges.filter((b) => b.unlocked).length;
  const streak = currentStreak(state.activities, today);

  const stats = [
    { label: 'Lifetime hours', value: life.totalHours, decimals: 1, icon: <Clock size={16} /> },
    { label: 'Sessions', value: life.sessions, decimals: 0, icon: <Footprints size={16} /> },
    { label: 'Active days', value: life.activeDays, decimals: 0, icon: <Star size={16} /> },
    { label: 'Longest streak', value: life.longestStreak, decimals: 0, icon: <Flame size={16} /> },
    { label: 'Sedentary breaks', value: state.breaksCompleted, decimals: 0, icon: <Coffee size={16} /> },
    { label: 'Community credits', value: credits, decimals: 0, icon: <HandHeart size={16} /> },
  ];

  return (
    <div className="animate-fade-up">
      <PageHeader title="Milestones" subtitle={`${unlocked} of ${badges.length} badges unlocked · current streak ${streak} day${streak === 1 ? '' : 's'}`} />

      <section className="card card-pad relative overflow-hidden" aria-labelledby="tier-title">
        <div
          className="pointer-events-none absolute -top-28 -right-16 h-80 w-80 rounded-full opacity-60 blur-3xl"
          style={{ background: `radial-gradient(circle, color-mix(in srgb, ${tier.current.color} 30%, transparent), transparent 70%)` }}
          aria-hidden="true"
        />
        <div className="relative flex flex-col gap-5 md:flex-row md:items-center">
          <div className="flex items-center gap-4">
            <span
              className="animate-pop-in grid h-20 w-20 shrink-0 place-items-center rounded-[26px] text-white shadow-lg"
              style={{ background: `linear-gradient(135deg, ${tier.current.color}, color-mix(in srgb, ${tier.current.color} 60%, #000))` }}
              aria-hidden="true"
            >
              <Award size={38} />
            </span>
            <div className="min-w-0">
              <p className="eyebrow">Current tier</p>
              <h2 id="tier-title" className="text-3xl font-extrabold tracking-tight text-ink">
                {tier.current.name}
              </h2>
              <p className="text-sm text-ink-3">
                <AnimatedNumber value={life.totalHours} decimals={1} className="font-bold text-ink" /> lifetime active hours
              </p>
            </div>
          </div>
          <div className="min-w-0 flex-1">
            {tier.next ? (
              <>
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="font-semibold text-ink-2">Next: {tier.next.name}</span>
                  <span className="tnum text-ink-3">
                    {tier.hoursToNext}h to go · {tier.pctToNext}%
                  </span>
                </div>
                <ProgressBar value={tier.pctToNext} label={`Progress to ${tier.next.name}`} className="mt-2" />
              </>
            ) : (
              <p className="text-sm font-semibold text-ink">Top tier reached — you're a Legend! 🏆</p>
            )}
            <ol className="mt-4 grid grid-cols-5 gap-1.5" aria-label="Tier ladder">
              {TIERS.map((t) => {
                const reached = life.totalHours >= t.minHours;
                const current = t.name === tier.current.name;
                return (
                  <li
                    key={t.name}
                    className={`flex min-w-0 flex-col items-center gap-1 rounded-2xl px-1 py-2 text-center transition ${current ? 'bg-surface-2 ring-1 ring-line-strong' : ''}`}
                  >
                    <span
                      className={`grid h-7 w-7 place-items-center rounded-full text-white ${reached ? '' : 'opacity-35 grayscale'}`}
                      style={{ background: t.color }}
                      aria-hidden="true"
                    >
                      {reached ? <Check size={14} strokeWidth={3} /> : <Lock size={12} />}
                    </span>
                    <span className={`w-full truncate text-[11px] font-bold ${reached ? 'text-ink' : 'text-ink-3'}`}>{t.name}</span>
                    <span className="tnum text-[10px] text-ink-3">{t.minHours}h+</span>
                    <span className="sr-only">{reached ? 'reached' : 'locked'}</span>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </section>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {stats.map((s) => (
          <div key={s.label} className="card px-4 py-3.5">
            <div className="flex items-center gap-1.5 text-ink-3">
              <span aria-hidden="true">{s.icon}</span>
              <span className="truncate text-[11.5px] font-semibold">{s.label}</span>
            </div>
            <AnimatedNumber value={s.value} decimals={s.decimals} className="mt-1 block text-2xl font-extrabold text-ink" />
          </div>
        ))}
      </div>

      <section className="mt-5" aria-labelledby="badges-title">
        <SectionTitle id="badges-title" title="Badges" subtitle="Unlock them by moving, hydrating, studying and taking breaks" />
        <ul className="stagger grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {badges.map((b) => {
            const Icon = ICONS[b.icon];
            return (
              <li
                key={b.id}
                className={`card relative flex items-start gap-3 overflow-hidden px-4 py-4 transition ${b.unlocked ? '' : 'opacity-90'}`}
              >
                {b.unlocked && (
                  <span
                    className="pointer-events-none absolute -top-10 -right-10 h-28 w-28 rounded-full opacity-70 blur-2xl"
                    style={{ background: 'radial-gradient(circle, color-mix(in srgb, var(--accent) 35%, transparent), transparent 70%)' }}
                    aria-hidden="true"
                  />
                )}
                <span
                  className={`relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${
                    b.unlocked ? 'bg-[linear-gradient(135deg,var(--accent),var(--accent-2))] text-accent-ink shadow-md' : 'bg-surface-2 text-ink-3'
                  }`}
                  aria-hidden="true"
                >
                  <Icon size={22} />
                </span>
                <div className="relative min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate font-bold text-ink">{b.name}</p>
                    {b.unlocked ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-[10.5px] font-bold text-success-text uppercase">
                        <Check size={11} strokeWidth={3} aria-hidden="true" /> Unlocked
                      </span>
                    ) : (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[10.5px] font-bold text-ink-3 uppercase">
                        <Lock size={10} aria-hidden="true" /> Locked
                      </span>
                    )}
                  </div>
                  <p className="text-[13px] text-ink-3">{b.description}</p>
                  <div className="mt-2 flex items-center gap-2">
                    <ProgressBar value={b.pct} height={6} label={`${b.name} progress`} />
                    <span className="tnum shrink-0 text-[11px] font-semibold text-ink-2">
                      {b.current}/{b.target}
                    </span>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="card card-pad mt-5" aria-labelledby="credits-title">
        <SectionTitle id="credits-title" title="Community credits" subtitle="A friendly way to compare effort with classmates — no account needed" />
        <ul className="grid gap-2 text-sm text-ink-2 sm:grid-cols-3">
          <li className="rounded-2xl bg-surface-2 px-3 py-2.5">
            <b className="text-ink">+1</b> for every 30 active minutes
          </li>
          <li className="rounded-2xl bg-surface-2 px-3 py-2.5">
            <b className="text-ink">+1 bonus</b> per 30 minutes of team sports
          </li>
          <li className="rounded-2xl bg-surface-2 px-3 py-2.5">
            <b className="text-ink">+1</b> for every 5 sedentary breaks
          </li>
        </ul>
      </section>
    </div>
  );
}
