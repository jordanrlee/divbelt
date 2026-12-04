import { beforeEach, describe, expect, it } from 'vitest';
import { openDb, type Db } from '@divbelt/storage';
import { parseImport } from '../src/shared/importer';
import { LinkStore, MIGRATIONS } from '../src/main/store';

const url = (id: string) => `https://www.pathofexile.com/trade2/search/poe2/Standard/${id}`;

let db: Db;
let store: LinkStore;
let clock = 1000;

beforeEach(() => {
  db = openDb(':memory:');
  expect(db.migrate(MIGRATIONS)).toEqual(['trade-links/001_links']);
  clock = 1000;
  store = new LinkStore(db, () => clock++);
});

const must = <T>(out: { ok: true; value: T } | { ok: false; error: string }): T => {
  if (!out.ok) throw new Error(out.error);
  return out.value;
};

describe('LinkStore links', () => {
  it('adds, lists, updates and deletes links', () => {
    const a = must(store.add({ name: '  Cheap   boots ', url: url('a') }));
    expect(a).toMatchObject({
      name: 'Cheap boots',
      url: url('a'),
      favorite: false,
      folderId: null,
      createdAt: 1000,
      usedAt: null,
      spec: null,
    });
    must(store.add({ name: 'Amulets', url: url('b'), favorite: true }));
    expect(store.links().map((l) => l.name)).toEqual(['Amulets', 'Cheap boots']);
    const edited = must(store.update(a.id, { name: 'Boots', url: url('c'), favorite: true }));
    expect(edited).toMatchObject({ name: 'Boots', url: url('c'), favorite: true });
    expect(store.remove(a.id)).toBe(true);
    expect(store.get(a.id)).toBeNull();
    expect(store.remove(a.id)).toBe(false);
  });

  it('rejects bad names, bad links, duplicates and missing folders', () => {
    expect(store.add({ name: ' ', url: url('a') })).toEqual({ ok: false, error: 'Give the link a name.' });
    expect(store.add({ name: 'x', url: 'https://example.com' }).ok).toBe(false);
    must(store.add({ name: 'First', url: url('a') }));
    expect(store.add({ name: 'Again', url: url('a') })).toEqual({
      ok: false,
      error: 'This link is already saved as "First".',
    });
    expect(store.add({ name: 'x', url: url('z'), folderId: 99 })).toEqual({
      ok: false,
      error: 'That folder no longer exists.',
    });
    const b = must(store.add({ name: 'Second', url: url('b') }));
    expect(store.update(b.id, { url: url('a') }).ok).toBe(false);
    expect(store.update(999, { name: 'x' }).ok).toBe(false);
  });

  it('keeps the saved search and records when a link was opened', () => {
    const spec = {
      name: null,
      type: 'Jacket',
      rarity: null,
      corrupted: null,
      itemLevelMin: null,
      onlineOnly: true,
      stats: [],
    };
    const a = must(store.add({ name: 'A', url: url('a'), spec, favorite: true }));
    const b = must(store.add({ name: 'B', url: url('b'), favorite: true }));
    expect(store.get(a.id)!.spec).toEqual(spec);
    store.touch(b.id);
    expect(store.get(b.id)!.usedAt).not.toBeNull();
    expect(store.favorites().map((l) => l.name)).toEqual(['B', 'A']);
  });
});

describe('LinkStore folders', () => {
  it('nests one level at most and keeps names unique among siblings', () => {
    const gear = must(store.addFolder('Gear'));
    const boots = must(store.addFolder('Boots', gear.id));
    expect(store.addFolder('Deeper', boots.id)).toEqual({
      ok: false,
      error: 'Folders go one level deep at most.',
    });
    expect(store.addFolder('gear').ok).toBe(false);
    expect(must(store.addFolder('Gear', gear.id)).parentId).toBe(gear.id);
    expect(store.renameFolder(boots.id, 'gear').ok).toBe(false);
    expect(must(store.renameFolder(boots.id, 'Shoes')).name).toBe('Shoes');
    expect(store.addFolder('  ').ok).toBe(false);
  });

  it('moves links up when a folder is deleted', () => {
    const gear = must(store.addFolder('Gear'));
    const boots = must(store.addFolder('Boots', gear.id));
    const maps = must(store.addFolder('Maps'));
    const a = must(store.add({ name: 'A', url: url('a'), folderId: gear.id }));
    const b = must(store.add({ name: 'B', url: url('b'), folderId: boots.id }));
    const c = must(store.add({ name: 'C', url: url('c'), folderId: maps.id }));
    expect(store.removeFolder(boots.id)).toBe(true);
    expect(store.get(b.id)!.folderId).toBe(gear.id);
    expect(store.removeFolder(gear.id)).toBe(true);
    expect(store.get(a.id)!.folderId).toBeNull();
    expect(store.get(b.id)!.folderId).toBeNull();
    expect(store.get(c.id)!.folderId).toBe(maps.id);
    expect(store.folders().map((f) => f.name)).toEqual(['Maps']);
    expect(store.removeFolder(gear.id)).toBe(false);
  });
});

describe('LinkStore import and export', () => {
  it('imports rows into folders and skips links that are already saved', () => {
    must(store.add({ name: 'Existing', url: url('a') }));
    const rows = must(
      parseImport(
        JSON.stringify([
          { name: 'Dup', url: url('a') },
          { name: 'Boots', url: url('b'), folder: 'Gear', subfolder: 'Feet', favorite: true },
          { name: 'Gloves', url: url('c'), folder: 'gear' },
          { name: 'Same twice', url: url('c') },
        ]),
        'Standard',
      ),
    ).rows;
    const report = store.importRows(rows);
    expect(report.added.map((a) => a.name)).toEqual(['Boots', 'Gloves']);
    expect(report.skipped).toEqual([
      { name: 'Dup', reason: 'Already saved as "Existing".' },
      { name: 'Same twice', reason: 'Already saved as "Gloves".' },
    ]);
    const folders = store.folders();
    expect(folders.map((f) => f.name).sort()).toEqual(['Feet', 'Gear']);
    const boots = store.findByUrl(url('b'))!;
    expect(boots.favorite).toBe(true);
    expect(folders.find((f) => f.id === boots.folderId)!.name).toBe('Feet');
  });

  it('exports every link in a form the import reads back', () => {
    const gear = must(store.addFolder('Gear'));
    const feet = must(store.addFolder('Feet', gear.id));
    must(store.add({ name: 'Boots', url: url('b'), folderId: feet.id, favorite: true }));
    must(store.add({ name: 'Loose', url: url('l') }));
    const file = store.exportFile();
    expect(file.links).toEqual([
      { name: 'Boots', url: url('b'), folder: 'Gear', subfolder: 'Feet', favorite: true },
      { name: 'Loose', url: url('l') },
    ]);

    const otherDb = openDb(':memory:');
    otherDb.migrate(MIGRATIONS);
    const other = new LinkStore(otherDb);
    const report = other.importRows(must(parseImport(JSON.stringify(file), 'Standard')).rows);
    expect(report.added).toHaveLength(2);
    expect(other.exportFile().links).toEqual(file.links);
  });
});
