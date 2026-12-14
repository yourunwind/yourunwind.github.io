import { Activity as Pulse, Bike, Dumbbell, Flower2, Footprints, HeartPulse, Leaf, Music, Trophy, Waves } from 'lucide-react';

const MAP: Record<string, typeof Pulse> = {
  Walking: Footprints,
  Running: Pulse,
  Cycling: Bike,
  Sports: Trophy,
  Yoga: Flower2,
  Strength: Dumbbell,
  Stretching: Leaf,
  Dance: Music,
  Swimming: Waves,
};

export function ActivityIcon({ name, size = 18, className = '' }: { name: string; size?: number; className?: string }) {
  const Icon = MAP[name] ?? HeartPulse;
  return <Icon size={size} className={className} aria-hidden="true" />;
}

export function ActivityBadge({ name, size = 40 }: { name: string; size?: number }) {
  return (
    <span
      className="grid shrink-0 place-items-center rounded-2xl bg-accent-soft text-accent-text"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <ActivityIcon name={name} size={Math.round(size * 0.46)} />
    </span>
  );
}
