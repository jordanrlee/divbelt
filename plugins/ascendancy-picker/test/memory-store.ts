import type { KvStore } from '@divbelt/storage';

/** A KvStore in memory that keeps values as JSON, like the real one. */
export function memoryStore(): KvStore {
  const m = new Map<string, string>();
  return {
    get: <T>(key: string, fallback: T): T => (m.has(key) ? (JSON.parse(m.get(key)!) as T) : fallback),
    set: (key, value) => void m.set(key, JSON.stringify(value)),
    delete: (key) => void m.delete(key),
    keys: () => [...m.keys()].sort(),
    entries: () => [...m.entries()].map(([k, v]) => [k, JSON.parse(v)] as [string, unknown]),
    clear: () => m.clear(),
  };
}
