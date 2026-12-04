import { DatabaseSync } from 'node:sqlite';
import kv001 from '../migrations/001_kv.sql?raw';

export interface Migration {
  /** Unique and stable, such as "core/001_kv" or "notes/001_notes". */
  id: string;
  sql: string;
}

export const CORE_MIGRATIONS: Migration[] = [{ id: 'core/001_kv', sql: kv001 }];

export type SqlValue = null | number | bigint | string | Uint8Array;

export interface Db {
  exec(sql: string): void;
  run(sql: string, ...params: SqlValue[]): { changes: number; lastInsertRowid: number | bigint };
  get<T = Record<string, SqlValue>>(sql: string, ...params: SqlValue[]): T | undefined;
  all<T = Record<string, SqlValue>>(sql: string, ...params: SqlValue[]): T[];
  transaction<T>(fn: () => T): T;
  migrate(migrations: Migration[]): string[];
  close(): void;
}

/** Opens a database file (or ":memory:") with WAL, foreign keys and the core migrations applied. */
export function openDb(path: string): Db {
  const raw = new DatabaseSync(path);
  raw.exec('PRAGMA foreign_keys = ON');
  if (path !== ':memory:') raw.exec('PRAGMA journal_mode = WAL');
  raw.exec('CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, applied_at INTEGER NOT NULL)');
  let depth = 0;
  const db: Db = {
    exec: (sql) => raw.exec(sql),
    run: (sql, ...params) => {
      const r = raw.prepare(sql).run(...params);
      return { changes: Number(r.changes), lastInsertRowid: r.lastInsertRowid };
    },
    get: <T>(sql: string, ...params: SqlValue[]) => raw.prepare(sql).get(...params) as T | undefined,
    all: <T>(sql: string, ...params: SqlValue[]) => raw.prepare(sql).all(...params) as T[],
    transaction<T>(fn: () => T): T {
      const sp = `sp${depth++}`;
      raw.exec(depth === 1 ? 'BEGIN' : `SAVEPOINT ${sp}`);
      try {
        const out = fn();
        raw.exec(depth === 1 ? 'COMMIT' : `RELEASE ${sp}`);
        return out;
      } catch (err) {
        raw.exec(depth === 1 ? 'ROLLBACK' : `ROLLBACK TO ${sp}; RELEASE ${sp}`);
        throw err;
      } finally {
        depth--;
      }
    },
    migrate(migrations) {
      const done = new Set(db.all<{ id: string }>('SELECT id FROM schema_migrations').map((r) => r.id));
      const applied: string[] = [];
      for (const m of migrations) {
        if (done.has(m.id)) continue;
        db.transaction(() => {
          raw.exec(m.sql);
          db.run('INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)', m.id, Date.now());
        });
        applied.push(m.id);
      }
      return applied;
    },
    close: () => raw.close(),
  };
  db.migrate(CORE_MIGRATIONS);
  return db;
}
