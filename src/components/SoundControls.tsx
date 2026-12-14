import { BellOff, BellRing, Volume2 } from 'lucide-react';
import { useApp } from '../state/context';
import { playRingtone, RINGTONES } from '../lib/sound';
import type { Ringtone } from '../lib/types';
import { Segmented, Toggle } from './ui/primitives';

/** Alarm on/off, ringtone choice (3 sounds) and a preview button. Shared by both timers and Personal Data. */
export function SoundControls({ className = '' }: { className?: string }) {
  const { state, dispatch } = useApp();
  const { soundOn, ringtone } = state.settings;
  const pick = (r: Ringtone) => {
    dispatch({ type: 'settings/update', patch: { ringtone: r, soundOn: true } });
    playRingtone(r, 1);
  };
  return (
    <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-surface-2/70 px-3 py-2 ${className}`}>
      <span className="flex items-center gap-2 text-sm font-semibold text-ink">
        {soundOn ? <BellRing size={16} className="text-accent-text" aria-hidden="true" /> : <BellOff size={16} className="text-ink-3" aria-hidden="true" />}
        Alarm
      </span>
      <Toggle label="Ring when a timer ends" checked={soundOn} onChange={(v) => dispatch({ type: 'settings/update', patch: { soundOn: v } })} />
      <div className="ml-auto flex min-w-0 flex-wrap items-center gap-1.5">
        <Segmented<Ringtone>
          size="sm"
          label="Ringtone"
          value={ringtone}
          onChange={pick}
          options={RINGTONES.map((r) => ({ value: r.id, label: r.label }))}
          className="bg-surface"
        />
        <button
          type="button"
          onClick={() => playRingtone(ringtone, 1)}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-ink-2 transition hover:bg-surface hover:text-ink sm:h-9 sm:w-9"
          aria-label={`Play the ${ringtone} ringtone`}
          title="Test sound"
        >
          <Volume2 size={18} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
