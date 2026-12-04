import type { BuildSnapshot } from '@divbelt/build';
import type { Db, Migration } from '@divbelt/storage';
import type { BuildEdits, BuildSummary, CalcResult, SavedBuild } from '../shared/types';

export const MIGRATIONS: Migration[] = [
  {
    id: 'pob/001_builds',
    sql: `CREATE TABLE pob_builds (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  origin TEXT NOT NULL,
  code TEXT NOT NULL,
  imported_at INTEGER NOT NULL,
  class_name TEXT NOT NULL DEFAULT '',
  ascendancy TEXT NOT NULL DEFAULT '',
  level INTEGER NOT NULL DEFAULT 1,
  build TEXT NOT NULL,
  calc TEXT
);
CREATE INDEX pob_builds_imported ON pob_builds (imported_at);`,
  },
  { id: 'pob/002_edits', sql: 'ALTER TABLE pob_builds ADD COLUMN edits TEXT;' },
];

interface Row {
  id: string;
  name: string;
  origin: string;
  code: string;
  imported_at: number;
  class_name: string;
  ascendancy: string;
  level: number;
  build: string;
  calc: string | null;
}

const SUMMARY = 'id, name, origin, imported_at, class_name, ascendancy, level';

const summary = (
  r: Pick<Row, 'id' | 'name' | 'origin' | 'imported_at' | 'class_name' | 'ascendancy' | 'level'>,
): BuildSummary => ({
  id: r.id,
  name: r.name,
  origin: r.origin,
  importedAt: Number(r.imported_at),
  className: r.class_name,
  ascendancy: r.ascendancy,
  level: Number(r.level),
});

const parse = <T>(text: string | null): T | null => {
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    return null;
  }
};

/** Imported builds with their original code, in SQL so the list can grow; backups cover the table. */
export class BuildStore {
  constructor(private readonly db: Db) {}

  /** Summaries, newest first. */
  list(): BuildSummary[] {
    return this.db
      .all<Row>(`SELECT ${SUMMARY} FROM pob_builds ORDER BY imported_at DESC, rowid DESC`)
      .map(summary);
  }

  /** The full build, or null when it is gone or its data is broken. */
  get(id: string): SavedBuild | null {
    const r = this.db.get<Row>('SELECT * FROM pob_builds WHERE id = ?', String(id));
    const build = r ? parse<BuildSnapshot>(r.build) : null;
    if (!r || !build || typeof build !== 'object') return null;
    return { ...summary(r), build, calc: parse<CalcResult>(r.calc) };
  }

  /** The original code, for an exact export. */
  code(id: string): string | null {
    return (
      this.db.get<{ code: string }>('SELECT code FROM pob_builds WHERE id = ?', String(id))?.code ?? null
    );
  }

  /** The id of the build saved from this exact code, if any. */
  findByCode(code: string): string | null {
    return this.db.get<{ id: string }>('SELECT id FROM pob_builds WHERE code = ?', code)?.id ?? null;
  }

  add(input: { id: string; name: string; code: string; build: BuildSnapshot }): BuildSummary {
    const b = input.build;
    this.db.run(
      'INSERT INTO pob_builds (id, name, origin, code, imported_at, class_name, ascendancy, level, build) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      input.id,
      input.name,
      b.origin,
      input.code,
      b.importedAt,
      b.className,
      b.ascendancy,
      b.level,
      JSON.stringify(b),
    );
    return summary({
      id: input.id,
      name: input.name,
      origin: b.origin,
      imported_at: b.importedAt,
      class_name: b.className,
      ascendancy: b.ascendancy,
      level: b.level,
    });
  }

  rename(id: string, name: string): boolean {
    return this.db.run('UPDATE pob_builds SET name = ? WHERE id = ?', name, String(id)).changes > 0;
  }

  setCalc(id: string, calc: CalcResult | null): boolean {
    return (
      this.db.run(
        'UPDATE pob_builds SET calc = ? WHERE id = ?',
        calc ? JSON.stringify(calc) : null,
        String(id),
      ).changes > 0
    );
  }

  /** The changes the user made in the app; empty when none. */
  edits(id: string): BuildEdits {
    const r = this.db.get<{ edits: string | null }>('SELECT edits FROM pob_builds WHERE id = ?', String(id));
    const e = parse<BuildEdits>(r?.edits ?? null);
    return e && typeof e === 'object' && !Array.isArray(e) ? e : {};
  }

  setEdits(id: string, edits: BuildEdits): boolean {
    const text = Object.keys(edits).length ? JSON.stringify(edits) : null;
    return this.db.run('UPDATE pob_builds SET edits = ? WHERE id = ?', text, String(id)).changes > 0;
  }

  remove(id: string): boolean {
    return this.db.run('DELETE FROM pob_builds WHERE id = ?', String(id)).changes > 0;
  }
}
