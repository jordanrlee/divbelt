import type { Db, Migration } from '@divbelt/storage';
import { validateCraft, type CraftFile } from '../shared/format';
import type { Craft } from '../shared/types';

export const MIGRATIONS: Migration[] = [
  {
    id: 'community-crafts/001_crafts',
    sql: `
CREATE TABLE community_crafts_crafts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  example INTEGER NOT NULL DEFAULT 0,
  updated TEXT NOT NULL
);
CREATE INDEX community_crafts_crafts_updated ON community_crafts_crafts (updated);
`,
  },
];

interface Row {
  id: number;
  body: string;
  example: number;
}

/** The craft library in the plugin's SQL table; every write goes through the file validator. */
export class CraftStore {
  constructor(
    private readonly db: Db,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {}

  private toCraft(r: Row): Craft | null {
    let raw: unknown;
    try {
      raw = JSON.parse(r.body);
    } catch {
      return null;
    }
    const v = validateCraft(raw);
    return v.ok ? { ...v.craft, id: r.id, example: r.example === 1 } : null;
  }

  list(): Craft[] {
    return this.db
      .all<Row>('SELECT id, body, example FROM community_crafts_crafts ORDER BY id')
      .map((r) => this.toCraft(r))
      .filter((c): c is Craft => c !== null);
  }

  get(id: number): Craft | null {
    const r = this.db.get<Row>('SELECT id, body, example FROM community_crafts_crafts WHERE id = ?', id);
    return r ? this.toCraft(r) : null;
  }

  /** Checks a craft and returns it in its stored form, or the problems. */
  private clean(c: unknown): { craft: CraftFile } | { errors: string[] } {
    const v = validateCraft(c, this.now());
    return v.ok ? { craft: v.craft } : { errors: v.errors };
  }

  add(c: unknown, example = false): { craft: Craft } | { errors: string[] } {
    const r = this.clean(c);
    if ('errors' in r) return r;
    const { lastInsertRowid } = this.db.run(
      'INSERT INTO community_crafts_crafts (title, body, example, updated) VALUES (?, ?, ?, ?)',
      r.craft.title,
      JSON.stringify(r.craft),
      example ? 1 : 0,
      r.craft.updated,
    );
    return { craft: { ...r.craft, id: Number(lastInsertRowid), example } };
  }

  /** Replaces a craft's content; keeps its created date and sets updated to now. */
  update(id: number, c: unknown): { craft: Craft } | { errors: string[] } {
    const old = this.get(id);
    if (!old) return { errors: ['That craft is no longer in the library.'] };
    const r = this.clean(c);
    if ('errors' in r) return r;
    const craft: CraftFile = { ...r.craft, created: old.created, updated: this.now() };
    this.db.run(
      'UPDATE community_crafts_crafts SET title = ?, body = ?, updated = ? WHERE id = ?',
      craft.title,
      JSON.stringify(craft),
      craft.updated,
      id,
    );
    return { craft: { ...craft, id, example: old.example } };
  }

  setRating(id: number, rating: number | null): Craft | null {
    const old = this.get(id);
    if (!old) return null;
    const r = this.update(id, { ...strip(old), rating });
    return 'craft' in r ? r.craft : null;
  }

  /** A copy named "<title> (copy)" with fresh dates. */
  duplicate(id: number): Craft | null {
    const old = this.get(id);
    if (!old) return null;
    const now = this.now();
    const title = `${old.title} (copy)`.slice(0, 120);
    const r = this.add({ ...strip(old), title, created: now, updated: now });
    return 'craft' in r ? r.craft : null;
  }

  remove(id: number): boolean {
    return this.db.run('DELETE FROM community_crafts_crafts WHERE id = ?', id).changes > 0;
  }
}

/** The file part of a library craft. */
export function strip(c: Craft): CraftFile {
  const { id: _id, example: _example, ...file } = c;
  return file;
}
