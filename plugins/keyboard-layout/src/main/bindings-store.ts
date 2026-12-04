import type { KvStore } from '@divbelt/storage';
import { ACTION_MAX, comboId, isLayer, NOTE_MAX, type GameBinding } from '../shared/bindings';
import { inputById } from '../shared/layout';

const KEY = 'bindings';

const oneLine = (s: string, max: number) => s.replace(/\s+/g, ' ').trim().slice(0, max);

/** A clean copy of a binding, or null when it names no diagram key or does nothing. */
export function cleanBinding(raw: unknown): GameBinding | null {
  const r = raw as Partial<GameBinding> | null;
  if (!r || typeof r.key !== 'string' || !inputById(r.key) || !isLayer(r.layer)) return null;
  if (typeof r.action !== 'string') return null;
  const action = oneLine(r.action, ACTION_MAX);
  if (!action) return null;
  return {
    key: r.key,
    layer: r.layer,
    action,
    note: typeof r.note === 'string' ? oneLine(r.note, NOTE_MAX) : '',
  };
}

/** The user's game bindings in the plugin's key/value store, one per key combination. */
export class BindingsStore {
  constructor(private readonly kv: KvStore) {}

  list(): GameBinding[] {
    const raw = this.kv.get<unknown>(KEY, []);
    if (!Array.isArray(raw)) return [];
    const seen = new Set<string>();
    const out: GameBinding[] = [];
    for (const r of raw) {
      const b = cleanBinding(r);
      if (!b || seen.has(comboId(b.key, b.layer))) continue;
      seen.add(comboId(b.key, b.layer));
      out.push(b);
    }
    return out;
  }

  /** Saves a binding over any on the same keys; `replaces` names the combination it was edited from. */
  save(raw: unknown, replaces?: string): GameBinding | null {
    const b = cleanBinding(raw);
    if (!b) return null;
    const combo = comboId(b.key, b.layer);
    const list = this.list();
    const at = list.findIndex((g) => {
      const c = comboId(g.key, g.layer);
      return c === combo || c === replaces;
    });
    const rest = list.filter((g) => {
      const c = comboId(g.key, g.layer);
      return c !== combo && c !== replaces;
    });
    if (at < 0) rest.push(b);
    else rest.splice(Math.min(at, rest.length), 0, b);
    this.kv.set(KEY, rest);
    return b;
  }

  remove(combo: string): boolean {
    const list = this.list();
    const rest = list.filter((g) => comboId(g.key, g.layer) !== combo);
    if (rest.length === list.length) return false;
    this.kv.set(KEY, rest);
    return true;
  }
}
