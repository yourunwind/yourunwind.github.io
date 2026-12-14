/**
 * Alarm sounds, synthesised with WebAudio (no audio files to download).
 *
 * Browsers keep audio locked until the person taps or types on the page, so
 * `unlockAudio()` runs on every pointer/key event: by the time a timer ends,
 * the AudioContext is already running and the alarm can actually ring.
 */
import type { Ringtone } from './types';

export const RINGTONES: { id: Ringtone; label: string; blurb: string }[] = [
  { id: 'chime', label: 'Chime', blurb: 'Bright bell arpeggio' },
  { id: 'alarm', label: 'Alarm', blurb: 'Classic digital beeps' },
  { id: 'marimba', label: 'Marimba', blurb: 'Warm wooden melody' },
];

interface Note {
  /** Start, seconds from the beginning of one pattern. */
  t: number;
  freq: number;
  dur: number;
  wave: OscillatorType;
  gain: number;
  /** Extra partial (multiple of freq) for a richer tone. */
  partial?: { mult: number; gain: number; dur: number };
}

const PATTERNS: Record<Ringtone, { notes: Note[]; length: number }> = {
  chime: {
    length: 1.7,
    notes: [1046.5, 1318.5, 1568, 2093].map((freq, i) => ({
      t: i * 0.16,
      freq,
      dur: 1.3,
      wave: 'sine' as const,
      gain: 0.32,
      partial: { mult: 2.01, gain: 0.08, dur: 0.5 },
    })),
  },
  alarm: {
    length: 1.25,
    notes: [0, 0.2, 0.4, 0.6].map((t) => ({ t, freq: 880, dur: 0.13, wave: 'square' as const, gain: 0.14 })),
  },
  marimba: {
    length: 1.6,
    notes: [
      [0, 784],
      [0.17, 988],
      [0.34, 1175],
      [0.51, 988],
      [0.85, 1568],
    ].map(([t, freq]) => ({ t, freq, dur: 0.55, wave: 'sine' as const, gain: 0.42, partial: { mult: 3.98, gain: 0.12, dur: 0.09 } })),
  },
};

let ctx: AudioContext | null = null;
let primed = false;
let current: { master: GainNode; until: number } | null = null;

function getCtx(): AudioContext | null {
  if (ctx) return ctx;
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    return ctx;
  } catch {
    return null;
  }
}

/** Call from a user gesture: resumes (or creates) the AudioContext so later alarms can play. */
export function unlockAudio(): void {
  const c = getCtx();
  if (!c) return;
  if (c.state === 'suspended') void c.resume().catch(() => undefined);
  if (!primed) {
    // iOS Safari only unlocks after something is actually played inside a gesture.
    try {
      const src = c.createBufferSource();
      src.buffer = c.createBuffer(1, 1, 22050);
      src.connect(c.destination);
      src.start(0);
      primed = true;
    } catch {
      /* ignore */
    }
  }
}

function schedule(c: AudioContext, id: Ringtone, repeats: number): void {
  stopRingtone();
  const { notes, length } = PATTERNS[id];
  const start = c.currentTime + 0.03;
  const master = c.createGain();
  master.gain.value = 0.9;
  const comp = c.createDynamicsCompressor();
  master.connect(comp).connect(c.destination);
  const tone = (at: number, freq: number, dur: number, wave: OscillatorType, peak: number) => {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = wave;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(peak, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(g).connect(master);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  };
  for (let r = 0; r < repeats; r++) {
    const base = start + r * length;
    for (const n of notes) {
      tone(base + n.t, n.freq, n.dur, n.wave, n.gain);
      if (n.partial) tone(base + n.t, n.freq * n.partial.mult, n.partial.dur, 'sine', n.partial.gain);
    }
  }
  current = { master, until: start + repeats * length + 1.5 };
}

/** Ring the chosen sound `repeats` times (about 1.5 s each). */
export function playRingtone(id: Ringtone, repeats = 3): void {
  const c = getCtx();
  if (!c) return;
  try {
    if (c.state === 'running') schedule(c, id, repeats);
    else
      void c.resume().then(
        () => schedule(c, id, repeats),
        () => undefined,
      );
  } catch {
    /* sound is optional */
  }
}

/** Fade out whatever is ringing now. */
export function stopRingtone(): void {
  if (!current || !ctx) return;
  const { master } = current;
  current = null;
  try {
    master.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.03);
    window.setTimeout(() => master.disconnect(), 250);
  } catch {
    /* ignore */
  }
}

export function isRinging(): boolean {
  return !!current && !!ctx && ctx.currentTime < current.until;
}

function vibrate(): void {
  try {
    navigator.vibrate?.([250, 120, 250, 120, 250]);
  } catch {
    /* not supported */
  }
}

/** Ring for an alarm, honouring the sound setting; also vibrates on phones that support it. */
export function ringAlarm(settings: { soundOn: boolean; ringtone: Ringtone }, repeats = 3): void {
  if (!settings.soundOn) return;
  playRingtone(settings.ringtone, repeats);
  vibrate();
}
