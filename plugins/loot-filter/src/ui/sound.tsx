import PlayArrowRounded from '@mui/icons-material/PlayArrowRounded';
import StopRounded from '@mui/icons-material/StopRounded';
import VolumeUpRounded from '@mui/icons-material/VolumeUpRounded';
import { IconButton, Tooltip } from '@mui/material';
import { usePlugin } from '@divbelt/ui';
import { useEffect, useId, useState, useSyncExternalStore, type MouseEvent } from 'react';
import { previewGain, type Sound } from '../shared/style';
import type { SoundFile } from '../shared/types';
import { errorText } from './errors';

export const PLUGIN = 'loot-filter';

export type AlertSound = NonNullable<Sound>;
type Phase = 'idle' | 'loading' | 'playing' | 'error';
type State = { owner: string | null; phase: Phase; error: string | null; flash: boolean };
type Fetch = (method: 'alert-sound' | 'custom-sound', arg: number | string) => Promise<SoundFile>;

const ERROR_SHOWN_MS = 4000;

/** Identifies a sound file regardless of its volume. */
const soundKey = (s: AlertSound): string => (s.kind === 'custom' ? `file:${s.file}` : `id:${s.id}`);

/** Plays one alert sound at a time and tells subscribers which button started it. */
class Player {
  /** `flash` is true for a few seconds after an error, while the error shows by itself. */
  state: State = { owner: null, phase: 'idle', error: null, flash: false };
  private listeners = new Set<() => void>();
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  private builtins = new Map<string, Promise<AudioBuffer>>();
  private run = 0;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };

  private set(owner: string | null, phase: Phase, error: string | null = null) {
    this.state = { owner, phase, error, flash: error !== null };
    for (const fn of this.listeners) fn();
    if (error === null) return;
    const shown = this.state;
    setTimeout(() => {
      if (this.state !== shown) return;
      this.state = { ...shown, flash: false };
      for (const fn of this.listeners) fn();
    }, ERROR_SHOWN_MS);
  }

  /** Changes the volume of the sound a button is playing. */
  volume(owner: string, volume: number) {
    if (this.gain && this.state.owner === owner) this.gain.gain.value = previewGain(volume);
  }

  stop() {
    this.run++;
    const s = this.source;
    this.source = null;
    this.gain = null;
    if (s) {
      s.onended = null;
      try {
        s.stop();
      } catch {
        // a source that never started has nothing to stop
      }
    }
    this.set(null, 'idle');
  }

  async play(sound: AlertSound, fetch: Fetch, owner: string): Promise<void> {
    this.stop();
    const run = this.run;
    const key = soundKey(sound);
    this.set(owner, 'loading');
    try {
      this.ctx ??= new AudioContext();
      const ctx = this.ctx;
      const decode = async () => {
        const file =
          sound.kind === 'custom'
            ? await fetch('custom-sound', sound.file)
            : await fetch('alert-sound', Number(sound.id));
        const bin = atob(file.data);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        try {
          return await ctx.decodeAudioData(bytes.buffer);
        } catch {
          throw new Error('This sound file cannot be played.');
        }
      };
      // built-in sounds stay decoded; a custom file is read again in case it changed
      let buffer: Promise<AudioBuffer>;
      if (sound.kind === 'custom') buffer = decode();
      else {
        buffer = this.builtins.get(key) ?? decode();
        this.builtins.set(key, buffer);
        buffer.catch(() => this.builtins.delete(key));
      }
      const audio = await buffer;
      if (run !== this.run) return;
      if (ctx.state === 'suspended') await ctx.resume();
      const gain = ctx.createGain();
      gain.gain.value = previewGain(sound.volume);
      gain.connect(ctx.destination);
      const source = ctx.createBufferSource();
      source.buffer = audio;
      source.connect(gain);
      source.onended = () => {
        if (this.source !== source) return;
        this.source = null;
        this.set(null, 'idle');
      };
      this.source = source;
      this.gain = gain;
      source.start();
      this.set(owner, 'playing');
    } catch (err) {
      if (run !== this.run) return;
      this.set(owner, 'error', errorText(err));
    }
  }
}

export const player = new Player();

const IDLE: State = { owner: null, phase: 'idle', error: null, flash: false };

/** A button's phase in the shared player, and its error message. */
function usePhase(owner: string): State {
  const state = useSyncExternalStore(player.subscribe, () => player.state);
  return state.owner === owner ? state : IDLE;
}

/** Plays an alert sound at its volume; a second click stops it. */
export function SoundButton({
  sound,
  variant = 'play',
  testId,
}: {
  sound: AlertSound;
  /** "play" is a control row button; "speaker" is the small icon beside a label preview. */
  variant?: 'play' | 'speaker';
  testId?: string;
}) {
  const api = usePlugin(PLUGIN);
  const owner = useId();
  const { phase, error, flash } = usePhase(owner);
  const [hover, setHover] = useState(false);
  useEffect(() => player.volume(owner, sound.volume), [owner, sound.volume]);
  // a sound stops with the button that started it
  useEffect(() => () => void (player.state.owner === owner && player.stop()), [owner]);

  const what = sound.kind === 'custom' ? `sound file ${sound.file}` : `sound ${sound.id}`;
  const busy = phase === 'loading' || phase === 'playing';
  const title = phase === 'error' && error ? error : busy ? 'Stop' : `Play ${what}, volume ${sound.volume}`;
  const click = (e: MouseEvent) => {
    e.stopPropagation();
    if (busy) player.stop();
    else void player.play(sound, (method, arg) => api.invoke<SoundFile>(method, arg), owner);
  };
  const speaker = variant === 'speaker';
  // the speaker keeps its glyph and lights up while it plays; a stop glyph would be too small there
  const Icon = speaker ? VolumeUpRounded : busy ? StopRounded : PlayArrowRounded;
  return (
    <Tooltip
      title={title}
      open={hover || flash}
      onOpen={() => setHover(true)}
      onClose={() => setHover(false)}
    >
      <IconButton
        aria-label={busy ? 'Stop' : `Play ${what}`}
        size="small"
        data-testid={testId}
        data-state={phase}
        onClick={click}
        onMouseDown={(e) => e.stopPropagation()}
        sx={{
          flexShrink: 0,
          ...(speaker && { p: '1px', width: 18, height: 18 }),
        }}
      >
        <Icon
          sx={{
            fontSize: speaker ? 16 : 20,
            color: phase === 'error' ? 'error.main' : busy ? 'primary.main' : undefined,
          }}
        />
      </IconButton>
    </Tooltip>
  );
}
