import type { Db, KvStore, Migration } from '@divbelt/storage';
import { parseStrokes } from '../shared/model';
import { NAME_MAX, type Board, type BoardSummary } from '../shared/types';

export const MIGRATIONS: Migration[] = [
  {
    id: 'whiteboard/001_boards',
    sql: `CREATE TABLE whiteboard_boards (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  strokes TEXT NOT NULL DEFAULT '[]',
  stroke_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);`,
  },
];

interface Row {
  id: string;
  name: string;
  strokes: string;
  stroke_count: number;
  created_at: number;
  updated_at: number;
}

const LAST = 'last-board';
const SUMMARY = 'id, name, stroke_count, created_at, updated_at';

const summary = (r: Omit<Row, 'strokes'>): BoardSummary => ({
  id: r.id,
  name: r.name,
  strokeCount: Number(r.stroke_count),
  createdAt: Number(r.created_at),
  updatedAt: Number(r.updated_at),
});

const cleanName = (name: unknown): string =>
  typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : '';

/** Named boards in SQL; the last opened board id lives in the plugin store. */
export class BoardStore {
  constructor(
    private readonly db: Db,
    private readonly store: KvStore,
    private readonly newId: () => string,
    private readonly now: () => number = Date.now,
  ) {}

  list(): BoardSummary[] {
    return this.db
      .all<Omit<Row, 'strokes'>>(`SELECT ${SUMMARY} FROM whiteboard_boards ORDER BY created_at, rowid`)
      .map(summary);
  }

  get(id: string): Board | null {
    const r = this.db.get<Row>('SELECT * FROM whiteboard_boards WHERE id = ?', String(id));
    return r ? { ...summary(r), strokes: parseStrokes(r.strokes) } : null;
  }

  /** Opens the board with this id, else the last opened, else the first; creates one when there is none. */
  open(id?: string | null): Board {
    const board =
      (id ? this.get(id) : null) ??
      this.get(this.store.get<string>(LAST, '')) ??
      this.get(this.list()[0]?.id ?? '') ??
      this.create();
    this.store.set(LAST, board.id);
    return board;
  }

  create(name?: string): Board {
    const t = this.now();
    const id = this.newId();
    const finalName = cleanName(name) || this.nextName();
    this.db.run(
      'INSERT INTO whiteboard_boards (id, name, strokes, stroke_count, created_at, updated_at) VALUES (?, ?, ?, 0, ?, ?)',
      id,
      finalName,
      '[]',
      t,
      t,
    );
    this.store.set(LAST, id);
    return { id, name: finalName, strokeCount: 0, createdAt: t, updatedAt: t, strokes: [] };
  }

  /** Replaces a board's strokes; returns null when the board no longer exists. */
  save(id: string, strokes: unknown): BoardSummary | null {
    const clean = parseStrokes(strokes);
    const r = this.db.run(
      'UPDATE whiteboard_boards SET strokes = ?, stroke_count = ?, updated_at = ? WHERE id = ?',
      JSON.stringify(clean),
      clean.length,
      this.now(),
      String(id),
    );
    return r.changes === 0 ? null : this.summaryOf(id);
  }

  /** Renames a board; an empty name keeps the old one. */
  rename(id: string, name: string): boolean {
    const n = cleanName(name);
    if (!n) return false;
    return this.db.run('UPDATE whiteboard_boards SET name = ? WHERE id = ?', n, String(id)).changes > 0;
  }

  remove(id: string): boolean {
    const gone = this.db.run('DELETE FROM whiteboard_boards WHERE id = ?', String(id)).changes > 0;
    if (this.store.get<string>(LAST, '') === id) this.store.delete(LAST);
    return gone;
  }

  private summaryOf(id: string): BoardSummary | null {
    const r = this.db.get<Omit<Row, 'strokes'>>(`SELECT ${SUMMARY} FROM whiteboard_boards WHERE id = ?`, id);
    return r ? summary(r) : null;
  }

  private nextName(): string {
    const used = new Set(this.list().map((b) => b.name));
    let n = 1;
    while (used.has(`Board ${n}`)) n++;
    return `Board ${n}`;
  }
}
