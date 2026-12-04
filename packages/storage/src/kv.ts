import type { Db } from './database';

export interface KvStore {
  get<T>(key: string, fallback: T): T;
  set(key: string, value: unknown): void;
  delete(key: string): void;
  keys(): string[];
  entries(): Array<[string, unknown]>;
  clear(): void;
}

/** A JSON key/value store scoped to one namespace; unreadable rows read as the fallback. */
export function kvStore(db: Db, ns: string, now: () => number = Date.now): KvStore {
  return {
    get<T>(key: string, fallback: T): T {
      const row = db.get<{ value: string }>('SELECT value FROM kv WHERE ns = ? AND key = ?', ns, key);
      if (!row) return fallback;
      try {
        return JSON.parse(row.value) as T;
      } catch {
        return fallback;
      }
    },
    set(key, value) {
      if (value === undefined) throw new Error(`kv "${ns}/${key}": undefined is not storable`);
      db.run(
        'INSERT INTO kv (ns, key, value, updated_at) VALUES (?, ?, ?, ?) ' +
          'ON CONFLICT (ns, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at',
        ns,
        key,
        JSON.stringify(value),
        now(),
      );
    },
    delete(key) {
      db.run('DELETE FROM kv WHERE ns = ? AND key = ?', ns, key);
    },
    keys() {
      return db.all<{ key: string }>('SELECT key FROM kv WHERE ns = ? ORDER BY key', ns).map((r) => r.key);
    },
    entries() {
      return db
        .all<{ key: string; value: string }>('SELECT key, value FROM kv WHERE ns = ? ORDER BY key', ns)
        .flatMap((r): Array<[string, unknown]> => {
          try {
            return [[r.key, JSON.parse(r.value)]];
          } catch {
            return [];
          }
        });
    },
    clear() {
      db.run('DELETE FROM kv WHERE ns = ?', ns);
    },
  };
}
