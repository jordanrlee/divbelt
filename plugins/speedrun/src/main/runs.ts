import type { Db, Migration } from '@divbelt/storage';
import { bestPerRoute, pickReference, routeOf } from '../shared/compare';
import type { RunRecord, RunSummary, Split } from '../shared/types';

export const MIGRATIONS: Migration[] = [
  {
    id: 'speedrun/001_runs',
    sql: `CREATE TABLE speedrun_runs (
  id TEXT PRIMARY KEY,
  started_at INTEGER NOT NULL,
  ended_at INTEGER NOT NULL,
  total_ms INTEGER NOT NULL,
  paused INTEGER NOT NULL DEFAULT 0,
  marked INTEGER NOT NULL DEFAULT 0,
  route TEXT NOT NULL,
  split_count INTEGER NOT NULL DEFAULT 0,
  splits TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX speedrun_runs_route ON speedrun_runs (route);`,
  },
];

interface Row {
  id: string;
  started_at: number;
  ended_at: number;
  total_ms: number;
  paused: number;
  marked: number;
  route: string;
  split_count: number;
  splits: string;
}

const SUMMARY = 'id, started_at, ended_at, total_ms, paused, marked, route, split_count';

const summary = (r: Omit<Row, 'splits'>): Omit<RunSummary, 'pb'> => ({
  id: r.id,
  startedAt: Number(r.started_at),
  endedAt: Number(r.ended_at),
  totalMs: Number(r.total_ms),
  paused: Number(r.paused) === 1,
  marked: Number(r.marked) === 1,
  route: r.route,
  splitCount: Number(r.split_count),
});

const parseSplits = (text: string): Split[] => {
  try {
    const v: unknown = JSON.parse(text);
    return Array.isArray(v) ? (v as Split[]) : [];
  } catch {
    return [];
  }
};

/** Finished runs in SQL, newest first; backups cover the table. */
export class RunStore {
  constructor(private readonly db: Db) {}

  /** Every run without splits, with its personal best flag. */
  list(): RunSummary[] {
    const rows = this.db
      .all<Omit<Row, 'splits'>>(`SELECT ${SUMMARY} FROM speedrun_runs ORDER BY started_at DESC, rowid DESC`)
      .map(summary);
    const pbs = new Set(bestPerRoute(rows).values());
    return rows.map((r) => ({ ...r, pb: pbs.has(r.id) }));
  }

  get(id: string): RunRecord | null {
    const r = this.db.get<Row>('SELECT * FROM speedrun_runs WHERE id = ?', String(id));
    return r ? { ...summary(r), splits: parseSplits(r.splits) } : null;
  }

  /** Every run with splits, newest first. */
  all(): RunRecord[] {
    return this.db
      .all<Row>('SELECT * FROM speedrun_runs ORDER BY started_at DESC, rowid DESC')
      .map((r) => ({ ...summary(r), splits: parseSplits(r.splits) }));
  }

  add(run: Omit<RunRecord, 'route' | 'marked'>): RunRecord {
    const full: RunRecord = { ...run, marked: false, route: routeOf(run.splits) };
    this.db.run(
      'INSERT INTO speedrun_runs (id, started_at, ended_at, total_ms, paused, marked, route, split_count, splits) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)',
      full.id,
      full.startedAt,
      full.endedAt,
      full.totalMs,
      full.paused ? 1 : 0,
      full.route,
      full.splits.length,
      JSON.stringify(full.splits),
    );
    return full;
  }

  remove(id: string): boolean {
    return this.db.run('DELETE FROM speedrun_runs WHERE id = ?', String(id)).changes > 0;
  }

  /** Marks a run as the personal best of its route, or clears the mark; one mark per route. */
  mark(id: string, on: boolean): boolean {
    const run = this.get(id);
    if (!run) return false;
    this.db.transaction(() => {
      if (on) this.db.run('UPDATE speedrun_runs SET marked = 0 WHERE route = ?', run.route);
      this.db.run('UPDATE speedrun_runs SET marked = ? WHERE id = ?', on ? 1 : 0, run.id);
    });
    return true;
  }

  /** The ids of every personal best. */
  bestIds(): Set<string> {
    return new Set(this.list().flatMap((r) => (r.pb ? [r.id] : [])));
  }

  /** The personal best these splits compare against, never the excluded run itself. */
  reference(splits: readonly Split[], excludeId?: string): RunRecord | null {
    const bests = [...this.bestIds()]
      .filter((id) => id !== excludeId)
      .flatMap((id) => {
        const r = this.get(id);
        return r ? [r] : [];
      });
    return pickReference(splits, bests);
  }
}
