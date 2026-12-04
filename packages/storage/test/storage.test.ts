import { describe, expect, it } from 'vitest';
import {
  exportBackup,
  importBackup,
  kvStore,
  openDb,
  parseBackup,
  resetNamespace,
  resetPluginTables,
} from '../src';

describe('openDb', () => {
  it('applies core migrations once', () => {
    const db = openDb(':memory:');
    expect(db.migrate([{ id: 'core/001_kv', sql: 'THIS IS NOT SQL' }])).toEqual([]);
    expect(db.all('SELECT id FROM schema_migrations')).toEqual([{ id: 'core/001_kv' }]);
  });

  it('rolls back a failed migration and keeps earlier ones', () => {
    const db = openDb(':memory:');
    expect(() =>
      db.migrate([
        { id: 'p/001', sql: 'CREATE TABLE a (x INT)' },
        { id: 'p/002', sql: 'CREATE TABLE b (x INT); BROKEN' },
      ]),
    ).toThrow();
    const ids = db.all<{ id: string }>('SELECT id FROM schema_migrations ORDER BY id').map((r) => r.id);
    expect(ids).toEqual(['core/001_kv', 'p/001']);
    expect(db.all("SELECT name FROM sqlite_master WHERE name = 'b'")).toEqual([]);
  });

  it('nests transactions with savepoints', () => {
    const db = openDb(':memory:');
    const kv = kvStore(db, 't');
    db.transaction(() => {
      kv.set('a', 1);
      expect(() =>
        db.transaction(() => {
          kv.set('b', 2);
          throw new Error('inner');
        }),
      ).toThrow('inner');
    });
    expect(kv.keys()).toEqual(['a']);
  });
});

describe('kvStore', () => {
  it('round-trips JSON values per namespace', () => {
    const db = openDb(':memory:');
    const a = kvStore(db, 'a');
    const b = kvStore(db, 'b');
    a.set('x', { n: 1, list: [1, 2] });
    b.set('x', 'other');
    expect(a.get('x', null)).toEqual({ n: 1, list: [1, 2] });
    expect(b.get('x', null)).toBe('other');
    expect(a.get('missing', 7)).toBe(7);
    a.set('x', false);
    expect(a.get('x', true)).toBe(false);
    a.delete('x');
    expect(a.keys()).toEqual([]);
  });

  it('rejects undefined and reads corrupt rows as the fallback', () => {
    const db = openDb(':memory:');
    const kv = kvStore(db, 'n');
    expect(() => kv.set('u', undefined)).toThrow();
    db.run("INSERT INTO kv VALUES ('n', 'bad', '{nope', 0)");
    expect(kv.get('bad', 'fb')).toBe('fb');
    expect(kv.entries()).toEqual([]);
  });
});

describe('backup', () => {
  it('exports non-cache rows and restores them over current data', () => {
    const db = openDb(':memory:');
    kvStore(db, 'settings/notes').set('opacity', 0.8);
    kvStore(db, 'cache/repoe').set('v', 'big');
    const backup = exportBackup(db, () => 5);
    expect(backup.rows).toEqual([{ ns: 'settings/notes', key: 'opacity', value: 0.8 }]);

    kvStore(db, 'settings/notes').set('opacity', 0.2);
    kvStore(db, 'layout').set('p', 1);
    expect(importBackup(db, parseBackup(JSON.parse(JSON.stringify(backup))))).toBe(1);
    expect(kvStore(db, 'settings/notes').get('opacity', 0)).toBe(0.8);
    expect(kvStore(db, 'layout').keys()).toEqual([]);
    expect(kvStore(db, 'cache/repoe').get('v', '')).toBe('big');
  });

  it('restores a backup from ExileKit, the old app name', () => {
    const db = openDb(':memory:');
    const old = {
      format: 'exilekit-backup',
      version: 2,
      exportedAt: 1,
      rows: [{ ns: 'settings/notes', key: 'a', value: 1 }],
    };
    expect(importBackup(db, parseBackup(old))).toBe(1);
    expect(kvStore(db, 'settings/notes').get('a', 0)).toBe(1);
  });

  it('refuses files that are not backups', () => {
    expect(() => parseBackup({ format: 'other' })).toThrow('Not a DivBelt backup');
    expect(() => parseBackup({ format: 'divbelt-backup', version: 3, rows: [] })).toThrow('version 3');
    expect(() => parseBackup({ format: 'divbelt-backup', version: 1, rows: [{ ns: 1 }] })).toThrow(
      'broken row',
    );
  });

  it('resets a namespace and its children only', () => {
    const db = openDb(':memory:');
    kvStore(db, 'settings').set('a', 1);
    kvStore(db, 'settings/notes').set('a', 1);
    kvStore(db, 'settings_x').set('a', 1);
    kvStore(db, 'settingsx').set('a', 1);
    expect(resetNamespace(db, 'settings')).toBe(2);
    expect(kvStore(db, 'settingsx').keys()).toEqual(['a']);
    expect(kvStore(db, 'settings_x').keys()).toEqual(['a']);
  });

  it('backs up and restores plugin tables, and clears tables a backup lacks', () => {
    const db = openDb(':memory:');
    db.migrate([
      { id: 'links/001', sql: 'CREATE TABLE links_rows (id INTEGER PRIMARY KEY, name TEXT, n INTEGER)' },
    ]);
    db.run("INSERT INTO links_rows (name, n) VALUES ('a', 1), ('b', 2)");
    const b = parseBackup(JSON.parse(JSON.stringify(exportBackup(db))));
    expect(b.tables).toEqual({
      links_rows: [
        { id: 1, name: 'a', n: 1 },
        { id: 2, name: 'b', n: 2 },
      ],
    });
    db.run("INSERT INTO links_rows (name, n) VALUES ('c', 3)");
    importBackup(db, b);
    expect(db.all('SELECT name FROM links_rows ORDER BY id')).toEqual([{ name: 'a' }, { name: 'b' }]);
    importBackup(db, { format: 'divbelt-backup', version: 1, exportedAt: 0, rows: [] });
    expect(db.all('SELECT * FROM links_rows')).toEqual([]);
    db.run("INSERT INTO links_rows (name, n) VALUES ('d', 4)");
    resetPluginTables(db);
    expect(db.all('SELECT * FROM links_rows')).toEqual([]);
  });

  it('resets plugin key/value data under data/<plugin>', () => {
    const db = openDb(':memory:');
    kvStore(db, 'data/notes').set('notes', [1]);
    resetNamespace(db, 'data');
    expect(kvStore(db, 'data/notes').keys()).toEqual([]);
  });
});
