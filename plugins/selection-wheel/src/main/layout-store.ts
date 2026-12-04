import type { KvStore } from '@divbelt/storage';
import { initialState, normalizeState, type WheelState } from '../shared/layouts';

const KEY = 'layouts';

/** Keeps the wheel layouts in the plugin's key/value store. */
export class LayoutStore {
  constructor(
    private readonly kv: KvStore,
    private readonly now: () => number = Date.now,
  ) {}

  get(): WheelState {
    const s = normalizeState(this.kv.get<unknown>(KEY, null));
    if (s) return s;
    const fresh = initialState(`l${this.now().toString(36)}`);
    this.kv.set(KEY, fresh);
    return fresh;
  }

  /** Stores a state after repair; returns null and keeps the old state when nothing usable came in. */
  save(raw: unknown): WheelState | null {
    const s = normalizeState(raw);
    if (!s) return null;
    this.kv.set(KEY, s);
    return s;
  }
}
