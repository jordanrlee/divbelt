import type { Db, Migration } from '@divbelt/storage';
import type { HistoryPoint } from '../shared/types';

export const MIGRATIONS: Migration[] = [
  {
    id: 'economy/001_history',
    sql: `CREATE TABLE economy_history (
  league TEXT NOT NULL,
  key TEXT NOT NULL,
  day INTEGER NOT NULL,
  value REAL NOT NULL,
  PRIMARY KEY (league, key, day)
) WITHOUT ROWID;
CREATE INDEX economy_history_day ON economy_history (day);`,
  },
];

/** One price a day per league and item; a later price on the same day replaces the earlier one. */
export class HistoryStore {
  constructor(private readonly db: Db) {}

  record(league: string, day: number, rows: ReadonlyArray<{ key: string; value: number }>): number {
    return this.db.transaction(() => {
      let n = 0;
      for (const r of rows) {
        if (!Number.isFinite(r.value) || r.value <= 0) continue;
        n += this.db.run(
          `INSERT INTO economy_history (league, key, day, value) VALUES (?, ?, ?, ?)
           ON CONFLICT (league, key, day) DO UPDATE SET value = excluded.value`,
          league,
          r.key,
          day,
          r.value,
        ).changes;
      }
      return n;
    });
  }

  points(league: string, key: string): HistoryPoint[] {
    return this.db
      .all<{ day: number; value: number }>(
        'SELECT day, value FROM economy_history WHERE league = ? AND key = ? ORDER BY day',
        league,
        key,
      )
      .map((r) => ({ day: Number(r.day), value: Number(r.value) }));
  }

  /** Deletes every point older than the given day. */
  prune(beforeDay: number): number {
    return this.db.run('DELETE FROM economy_history WHERE day < ?', beforeDay).changes;
  }

  count(): number {
    return Number(this.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM economy_history')?.n ?? 0);
  }
}
