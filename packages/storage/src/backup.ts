import type { Db, SqlValue } from './database';

export interface BackupRow {
  ns: string;
  key: string;
  value: unknown;
}

export interface Backup {
  format: 'divbelt-backup';
  version: 1 | 2;
  exportedAt: number;
  rows: BackupRow[];
  /** Rows of every plugin table, by table name (version 2 and later). */
  tables?: Record<string, Array<Record<string, SqlValue>>>;
}

const CORE_TABLES = new Set(['kv', 'schema_migrations']);

/** Plugin-owned tables: everything except the core tables and SQLite's own. */
export function pluginTables(db: Db): string[] {
  return db
    .all<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .map((r) => r.name)
    .filter((n) => !CORE_TABLES.has(n));
}

const quote = (name: string) => `"${name.replace(/"/g, '""')}"`;

/** Namespaces that hold rebuildable data stay out of backups and survive restores. */
export const isCacheNamespace = (ns: string): boolean => ns.startsWith('cache/');

export function exportBackup(db: Db, now: () => number = Date.now): Backup {
  const rows = db
    .all<{ ns: string; key: string; value: string }>('SELECT ns, key, value FROM kv ORDER BY ns, key')
    .filter((r) => !isCacheNamespace(r.ns))
    .flatMap((r): BackupRow[] => {
      try {
        return [{ ns: r.ns, key: r.key, value: JSON.parse(r.value) }];
      } catch {
        return [];
      }
    });
  const tables: Record<string, Array<Record<string, SqlValue>>> = {};
  for (const t of pluginTables(db)) {
    tables[t] = db
      .all<Record<string, SqlValue>>(`SELECT * FROM ${quote(t)}`)
      .map((r) =>
        Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === 'bigint' ? Number(v) : v])),
      );
  }
  return { format: 'divbelt-backup', version: 2, exportedAt: now(), rows, tables };
}

/** Throws a readable error when the value is not a backup this version can restore; ExileKit backups count. */
export function parseBackup(value: unknown): Backup {
  const b = value as ({ format?: unknown } & Partial<Omit<Backup, 'format'>>) | null;
  if (!b || typeof b !== 'object' || (b.format !== 'divbelt-backup' && b.format !== 'exilekit-backup'))
    throw new Error('Not a DivBelt backup file.');
  if (b.version !== 1 && b.version !== 2)
    throw new Error(`Backup version ${String(b.version)} is not supported.`);
  if (b.tables !== undefined && (typeof b.tables !== 'object' || b.tables === null))
    throw new Error('The backup has broken tables.');
  if (!Array.isArray(b.rows)) throw new Error('The backup has no rows.');
  for (const r of b.rows) {
    if (!r || typeof r.ns !== 'string' || typeof r.key !== 'string' || r.value === undefined)
      throw new Error('The backup has a broken row.');
  }
  return b as Backup;
}

/** Replaces every non-cache row and every plugin table with the backup's data in one transaction. */
export function importBackup(db: Db, backup: Backup, now: () => number = Date.now): number {
  const rows = backup.rows.filter((r) => !isCacheNamespace(r.ns));
  let tableRows = 0;
  db.transaction(() => {
    for (const t of pluginTables(db)) {
      db.run(`DELETE FROM ${quote(t)}`);
      const cols = new Set(db.all<{ name: string }>(`PRAGMA table_info(${quote(t)})`).map((c) => c.name));
      for (const r of backup.tables?.[t] ?? []) {
        const keys = Object.keys(r).filter((k) => cols.has(k));
        if (!keys.length) continue;
        db.run(
          `INSERT INTO ${quote(t)} (${keys.map(quote).join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`,
          ...keys.map((k) => r[k] as SqlValue),
        );
        tableRows++;
      }
    }
    for (const { ns } of db.all<{ ns: string }>('SELECT DISTINCT ns FROM kv'))
      if (!isCacheNamespace(ns)) db.run('DELETE FROM kv WHERE ns = ?', ns);
    const t = now();
    for (const r of rows)
      db.run(
        'INSERT INTO kv (ns, key, value, updated_at) VALUES (?, ?, ?, ?)',
        r.ns,
        r.key,
        JSON.stringify(r.value),
        t,
      );
  });
  return rows.length + tableRows;
}

/** Empties every plugin table, for a full reset. */
export function resetPluginTables(db: Db): void {
  db.transaction(() => {
    for (const t of pluginTables(db)) db.run(`DELETE FROM ${quote(t)}`);
  });
}

/** Deletes every row whose namespace equals the prefix or starts with "prefix/". */
export function resetNamespace(db: Db, prefix: string): number {
  const like = `${prefix.replace(/[\\%_]/g, (c) => `\\${c}`)}/%`;
  return db.run("DELETE FROM kv WHERE ns = ? OR ns LIKE ? ESCAPE '\\'", prefix, like).changes;
}
