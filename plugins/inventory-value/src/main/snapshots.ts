import type { Db, Migration } from '@divbelt/storage';
import { parseItems, totals } from '../shared/scan';
import type { Rates, ScanItem, Snapshot, SnapshotSummary } from '../shared/types';

export const MIGRATIONS: Migration[] = [
  {
    id: 'inventory-value/001_snapshots',
    sql: `CREATE TABLE inventory_value_snapshots (
  id TEXT PRIMARY KEY,
  taken_at INTEGER NOT NULL,
  league TEXT NOT NULL,
  total REAL NOT NULL,
  row_count INTEGER NOT NULL,
  item_count INTEGER NOT NULL,
  unpriced INTEGER NOT NULL,
  rates TEXT NOT NULL DEFAULT '{}',
  items TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX inventory_value_snapshots_league ON inventory_value_snapshots (league, taken_at);`,
  },
];

interface Row {
  id: string;
  taken_at: number;
  league: string;
  total: number;
  row_count: number;
  item_count: number;
  unpriced: number;
  rates: string;
  items: string;
}

const SUMMARY = 'id, taken_at, league, total, row_count, item_count, unpriced, rates';

const parseRates = (text: string): Rates => {
  try {
    const v = JSON.parse(text) as Partial<Rates> | null;
    return {
      exalted: typeof v?.exalted === 'number' ? v.exalted : 0,
      chaos: typeof v?.chaos === 'number' ? v.chaos : 0,
    };
  } catch {
    return { exalted: 0, chaos: 0 };
  }
};

const summary = (r: Omit<Row, 'items'>): SnapshotSummary => ({
  id: r.id,
  takenAt: Number(r.taken_at),
  league: r.league,
  total: Number(r.total),
  rows: Number(r.row_count),
  count: Number(r.item_count),
  unpriced: Number(r.unpriced),
  rates: parseRates(r.rates),
});

/** Saved scans with their totals, in SQL so the history can grow; backups cover the table. */
export class SnapshotStore {
  constructor(private readonly db: Db) {}

  /** Summaries newest first, optionally for one league. */
  list(league?: string | null): SnapshotSummary[] {
    const rows = league
      ? this.db.all<Omit<Row, 'items'>>(
          `SELECT ${SUMMARY} FROM inventory_value_snapshots WHERE league = ? ORDER BY taken_at DESC, rowid DESC`,
          league,
        )
      : this.db.all<Omit<Row, 'items'>>(
          `SELECT ${SUMMARY} FROM inventory_value_snapshots ORDER BY taken_at DESC, rowid DESC`,
        );
    return rows.map(summary);
  }

  get(id: string): Snapshot | null {
    const r = this.db.get<Row>('SELECT * FROM inventory_value_snapshots WHERE id = ?', String(id));
    if (!r) return null;
    let items: unknown = [];
    try {
      items = JSON.parse(r.items);
    } catch {
      // a broken row still shows its totals
    }
    return { ...summary(r), items: parseItems(items) };
  }

  /** Leagues that have snapshots, most recent first. */
  leagues(): string[] {
    return this.db
      .all<{ league: string }>(
        'SELECT league FROM inventory_value_snapshots GROUP BY league ORDER BY MAX(taken_at) DESC',
      )
      .map((r) => r.league);
  }

  add(input: {
    id: string;
    takenAt: number;
    league: string;
    rates: Rates;
    items: ScanItem[];
  }): SnapshotSummary {
    const t = totals(input.items);
    this.db.run(
      'INSERT INTO inventory_value_snapshots (id, taken_at, league, total, row_count, item_count, unpriced, rates, items) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      input.id,
      input.takenAt,
      input.league,
      t.total,
      input.items.length,
      t.count,
      t.unpriced,
      JSON.stringify(input.rates),
      JSON.stringify(input.items),
    );
    return {
      id: input.id,
      takenAt: input.takenAt,
      league: input.league,
      total: t.total,
      rows: input.items.length,
      count: t.count,
      unpriced: t.unpriced,
      rates: input.rates,
    };
  }

  remove(id: string): boolean {
    return this.db.run('DELETE FROM inventory_value_snapshots WHERE id = ?', String(id)).changes > 0;
  }
}
