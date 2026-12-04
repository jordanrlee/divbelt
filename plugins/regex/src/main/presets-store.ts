import type { KvStore } from '@divbelt/storage';
import { initialState, normalizeState, type PresetState } from '../shared/presets';

const KEY = 'presets';

/** Keeps the preset state in the plugin's key/value store. */
export class PresetStore {
  private counter = 0;

  constructor(
    private readonly kv: KvStore,
    private readonly now: () => number = Date.now,
  ) {}

  /** A fresh preset id that no stored preset uses. */
  newId(): string {
    const taken = new Set(this.get().presets.map((p) => p.id));
    const make = () => `p${this.now().toString(36)}${(this.counter++).toString(36)}`;
    let id = make();
    while (taken.has(id)) id = make();
    return id;
  }

  get(): PresetState {
    const s = normalizeState(this.kv.get<unknown>(KEY, null));
    if (s) return s;
    const fresh = initialState(`p${this.now().toString(36)}`);
    this.kv.set(KEY, fresh);
    return fresh;
  }

  /** Applies a change and saves the result. */
  update(fn: (s: PresetState) => PresetState): PresetState {
    const next = fn(this.get());
    this.kv.set(KEY, next);
    return next;
  }
}
