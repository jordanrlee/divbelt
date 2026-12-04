import type { Rect } from './geometry';

export interface ZoneChange {
  name: string;
  areaLevel?: number;
  areaId?: string;
  at: number;
}

export interface GameWindowState {
  found: boolean;
  focused: boolean;
  bounds: Rect | null;
  fullscreen: boolean;
  /** False when the game runs with higher rights than the app, so the overlay cannot attach. */
  hasAccess?: boolean;
}

export interface GameEvents {
  'game:window': GameWindowState;
  'zone:changed': ZoneChange;
  'character:level': { character: string; characterClass: string; level: number; at: number };
  'item:captured': { raw: string; at: number };
  'hotkey:fired': { id: string; at: number };
  'economy:updated': { league: string; at: number };
  'data:updated': { version: string; at: number };
  /** Asks the stash grid to highlight cells or slots of a tab. */
  'stash:highlight': {
    tab: string;
    targets: Array<{ x: number; y: number; w?: number; h?: number } | { slot: number }>;
    tone?: 'accent' | 'good' | 'warn' | 'crit';
    source?: string;
    ttlMs?: number;
  };
  /** Clears stash highlights, only those of `source` when given. */
  'stash:clear-highlight': { source?: string };
  'settings:changed': { key: string };
  'clientlog:status': { status: ClientLogStatus; path: string | null };
  'clientlog:line': { text: string; at: number };
  /** The active build changed; read it with services.builds.active(). */
  'build:changed': { at: number; label: string | null };
  /** The GGG account sign-in changed. */
  'account:changed': { at: number; signedIn: boolean };
}

export type ClientLogStatus = 'ok' | 'not-found' | 'unreadable' | 'idle';

export type Unsubscribe = () => void;

export interface EventBus<E extends object = GameEvents> {
  on<K extends keyof E>(k: K, fn: (p: E[K]) => void): Unsubscribe;
  once<K extends keyof E>(k: K, fn: (p: E[K]) => void): Unsubscribe;
  emit<K extends keyof E>(k: K, p: E[K]): void;
}

/** A synchronous typed bus; a throwing listener is reported and does not stop the others. */
export function createEventBus<E extends object = GameEvents>(
  onError: (err: unknown, event: keyof E) => void = (err) => console.error(err),
): EventBus<E> {
  const listeners = new Map<keyof E, Set<(p: unknown) => void>>();
  const on = <K extends keyof E>(k: K, fn: (p: E[K]) => void): Unsubscribe => {
    let set = listeners.get(k);
    if (!set) listeners.set(k, (set = new Set()));
    const f = fn as (p: unknown) => void;
    set.add(f);
    return () => {
      set.delete(f);
    };
  };
  return {
    on,
    once(k, fn) {
      const off = on(k, (p) => {
        off();
        fn(p);
      });
      return off;
    },
    emit(k, p) {
      for (const fn of [...(listeners.get(k) ?? [])]) {
        try {
          fn(p);
        } catch (err) {
          onError(err, k);
        }
      }
    },
  };
}
