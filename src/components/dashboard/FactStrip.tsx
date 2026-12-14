import { useEffect, useState } from 'react';
import { ChevronRight, Lightbulb } from 'lucide-react';
import { FACTS, factAt, factIndexForDate } from '../../lib/facts';

export function FactStrip({ today }: { today: string }) {
  const [index, setIndex] = useState(() => factIndexForDate(today));
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => setIndex((i) => i + 1), 14_000);
    return () => window.clearInterval(id);
  }, [paused]);

  const fact = factAt(index);
  const n = ((index % FACTS.length) + FACTS.length) % FACTS.length;

  return (
    <div
      className="mb-5 flex h-12 items-center gap-2 overflow-hidden rounded-2xl border border-line bg-surface pr-1 pl-3 sm:pl-4"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <span className="flex shrink-0 items-center gap-1.5 text-[11px] font-bold tracking-[0.06em] text-accent-text uppercase">
        <Lightbulb size={15} aria-hidden="true" />
        <span className="hidden sm:inline">Did you know?</span>
      </span>
      <p key={index} className="animate-fact min-w-0 flex-1 truncate text-[13.5px] text-ink-2" aria-live="polite" title={fact}>
        <span className="sr-only">Did you know? </span>
        {fact}
      </p>
      <span className="tnum hidden shrink-0 text-[11px] text-ink-3 md:inline">
        {n + 1}/{FACTS.length}
      </span>
      <button
        type="button"
        onClick={() => setIndex((i) => i + 1)}
        aria-label="Show next fact"
        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl text-ink-3 transition hover:bg-surface-2 hover:text-ink"
      >
        <ChevronRight size={18} />
      </button>
    </div>
  );
}
