import { describe, expect, it } from 'vitest';
import { openDb } from '@divbelt/storage';
import { CraftStore, MIGRATIONS, strip } from '../src/main/store';
import { good, NOW } from './fixtures';

function store() {
  const db = openDb(':memory:');
  db.migrate(MIGRATIONS);
  const clock = { now: NOW };
  return { db, clock, store: new CraftStore(db, () => clock.now) };
}

describe('craft store', () => {
  it('names its tables after the plugin', () => {
    const { db } = store();
    const tables = db
      .all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'community%'")
      .map((t) => t.name);
    expect(tables).toEqual(['community_crafts_crafts']);
    expect(MIGRATIONS.map((m) => m.id)).toEqual(['community-crafts/001_crafts']);
  });

  it('adds, lists and reads crafts', () => {
    const { store: s } = store();
    const r = s.add(good());
    expect('craft' in r && r.craft).toMatchObject({ id: 1, title: 'Ring', example: false });
    s.add({ ...good(), title: 'Belt' }, true);
    expect(s.list().map((c) => [c.title, c.example])).toEqual([
      ['Ring', false],
      ['Belt', true],
    ]);
    expect(s.get(2)?.title).toBe('Belt');
    expect(s.get(99)).toBeNull();
  });

  it('refuses an invalid craft and stores nothing', () => {
    const { store: s } = store();
    expect(s.add({ ...good(), title: '' })).toEqual({ errors: ['The craft "title" is empty.'] });
    expect(s.list()).toEqual([]);
  });

  it('updates content, keeps the created date and stamps the change', () => {
    const { store: s, clock } = store();
    s.add(good());
    clock.now = '2026-12-05T00:00:00.000Z';
    const r = s.update(1, { ...good(), title: 'Better ring', created: '2020-01-01T00:00:00.000Z' });
    expect('craft' in r && r.craft).toMatchObject({
      title: 'Better ring',
      created: NOW,
      updated: '2026-12-05T00:00:00.000Z',
    });
    expect(s.get(1)?.title).toBe('Better ring');
    expect(s.update(1, { ...good(), steps: [] })).toEqual({ errors: ['The craft needs at least one step.'] });
    expect(s.update(9, good())).toEqual({ errors: ['That craft is no longer in the library.'] });
  });

  it('rates, duplicates and removes', () => {
    const { store: s } = store();
    s.add(good(), true);
    expect(s.setRating(1, 2)?.rating).toBe(2);
    expect(s.setRating(1, null)?.rating).toBeNull();
    const copy = s.duplicate(1);
    expect(copy).toMatchObject({ id: 2, title: 'Ring (copy)', example: false, rating: null });
    expect(strip(copy!).steps).toEqual(good().steps);
    expect(s.remove(1)).toBe(true);
    expect(s.remove(1)).toBe(false);
    expect(s.list().map((c) => c.id)).toEqual([2]);
  });

  it('skips a row whose body is damaged', () => {
    const { db, store: s } = store();
    s.add(good());
    db.run("INSERT INTO community_crafts_crafts (title, body, updated) VALUES ('x', '{bad', ?)", NOW);
    expect(s.list()).toHaveLength(1);
    expect(s.get(2)).toBeNull();
  });
});
