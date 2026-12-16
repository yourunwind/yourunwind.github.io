import { useEffect, useMemo, useState } from 'react';
import { Bot, Brain, CloudOff, Droplets, Footprints, PartyPopper, RefreshCw, Salad, Sparkles, BedDouble } from 'lucide-react';
import { useApp } from '../../state/context';
import { buildCoachInput, offlineCoach, type CoachReply, type CoachTag } from '../../lib/coach';
import { API_AVAILABLE, fetchCoach, fetchHealth } from '../../lib/api';
import { Button } from '../ui/Button';

const TAG_ICON: Record<CoachTag, typeof Bot> = {
  move: Footprints,
  recover: BedDouble,
  fuel: Salad,
  focus: Brain,
  hydrate: Droplets,
  celebrate: PartyPopper,
};

export function CoachPanel() {
  const { state, today } = useApp();
  const input = useMemo(() => buildCoachInput(state, today), [state, today]);
  const inputKey = JSON.stringify(input);
  const offline = useMemo(() => offlineCoach(input), [input]);
  const [ai, setAi] = useState<{ key: string; reply: CoachReply } | null>(null);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<'unknown' | 'ai' | 'offline'>('unknown');
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetchHealth()
      .then((h) => alive && setStatus(h.ai ? 'ai' : 'offline'))
      .catch(() => alive && setStatus('offline'));
    return () => {
      alive = false;
    };
  }, []);

  const reply = ai && ai.key === inputKey ? ai.reply : offline;
  const stale = ai !== null && ai.key !== inputKey;

  const ask = async () => {
    setLoading(true);
    setNote(null);
    try {
      // Only the first name / nickname and summary numbers leave the browser.
      const r = await fetchCoach({ ...input, name: input.name.split(' ')[0] || 'Student' });
      setAi({ key: inputKey, reply: r });
      if (r.source === 'offline')
        setNote(
          r.reason === 'not-configured'
            ? 'No AI key is configured on the server — showing built-in coaching from your data.'
            : 'The AI coach is unavailable right now — showing built-in coaching from your data.',
        );
    } catch {
      setAi(null);
      setNote(
        API_AVAILABLE
          ? 'Coach server unreachable — showing offline coaching from your data.'
          : 'This web version has no AI server, so it uses built-in coaching from your data. Run FitStreak with its server and an API key for AI replies.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="card card-pad relative overflow-hidden" aria-labelledby="coach-title" aria-busy={loading}>
      <div
        className="pointer-events-none absolute -bottom-20 -left-16 h-56 w-56 rounded-full opacity-50 blur-3xl"
        style={{ background: 'radial-gradient(circle, color-mix(in srgb, var(--sleep) 22%, transparent), transparent 70%)' }}
        aria-hidden="true"
      />
      <div className="relative flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[linear-gradient(135deg,var(--sleep),var(--water))] text-white shadow-lg">
            <Bot size={22} aria-hidden="true" />
          </span>
          <div>
            <h2 id="coach-title" className="text-lg font-bold tracking-tight text-ink">
              AI Fitness Coach
            </h2>
            <p className="flex items-center gap-1.5 text-xs text-ink-3">
              {reply.source === 'ai' ? (
                <>
                  <Sparkles size={12} className="text-accent-text" aria-hidden="true" /> Personalised by AI from your week
                </>
              ) : (
                <>
                  <CloudOff size={12} aria-hidden="true" /> Offline coaching · computed from your data
                </>
              )}
            </p>
          </div>
        </div>
        <Button
          variant="secondary"
          size="sm"
          onClick={ask}
          disabled={loading}
          icon={loading ? <RefreshCw size={15} className="animate-spin" /> : <Sparkles size={15} />}
        >
          {loading ? 'Thinking…' : status === 'ai' ? 'Ask AI coach' : 'Refresh coaching'}
        </Button>
      </div>

      <p className="relative mt-4 text-[17px] leading-snug font-bold tracking-tight text-ink">{reply.headline}</p>
      {stale && <p className="relative mt-1 text-xs text-ink-3">Your data changed since the last AI reply — showing up-to-date offline tips.</p>}
      {note && <p className="relative mt-1 text-xs text-ink-3">{note}</p>}

      <ul className="relative mt-4 grid gap-2.5 sm:grid-cols-2">
        {loading
          ? [0, 1, 2, 3].map((i) => <li key={i} className="skeleton h-[92px] rounded-2xl" />)
          : reply.tips.map((t, i) => {
              const Icon = TAG_ICON[t.tag];
              return (
                <li
                  key={`${t.title}-${i}`}
                  className={`animate-fade-up rounded-2xl border border-line bg-surface-2/70 p-3.5 ${i === 0 && reply.tips.length % 2 === 1 ? 'sm:col-span-2' : ''}`}
                  style={{ animationDelay: `${i * 60}ms` }}
                >
                  <p className="flex items-center gap-2 text-sm font-bold text-ink">
                    <Icon size={16} className="shrink-0 text-accent-text" aria-hidden="true" />
                    {t.title}
                  </p>
                  <p className="mt-1 text-[13px] leading-snug text-ink-2">{t.detail}</p>
                </li>
              );
            })}
      </ul>
      <p className="relative mt-3 text-[11px] text-ink-3">General wellness guidance for students — not medical advice.</p>
    </section>
  );
}
