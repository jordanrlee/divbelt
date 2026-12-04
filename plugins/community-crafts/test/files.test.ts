import { mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { openDb } from '@divbelt/storage';
import { exportCraft, exportFolder, importFiles, IMPORT_MAX } from '../src/main/files';
import { CraftStore, MIGRATIONS } from '../src/main/store';
import { FILE_MAX, parseCraftText, serializeCraft } from '../src/shared/format';
import { good, NOW } from './fixtures';

const temp = () => mkdtempSync(join(tmpdir(), 'ek-crafts-'));
const fresh = () => {
  const db = openDb(':memory:');
  db.migrate(MIGRATIONS);
  return new CraftStore(db, () => NOW);
};

describe('import', () => {
  it('reports each file and imports only the good ones', () => {
    const store = fresh();
    const results = importFiles(store, [
      { name: 'ring.json', text: serializeCraft(good()) },
      { name: 'broken.json', text: '{ nope' },
      { name: 'future.json', text: JSON.stringify({ ...good(), schemaVersion: 7 }) },
      { name: '', text: JSON.stringify({ ...good(), title: 'Pasted' }) },
    ]);
    expect(results.map((r) => [r.source, r.ok, r.title])).toEqual([
      ['ring.json', true, 'Ring'],
      ['broken.json', false, null],
      ['future.json', false, null],
      ['Pasted text', true, 'Pasted'],
    ]);
    expect(results[1]!.errors[0]).toMatch(/not valid JSON/);
    expect(results[2]!.errors).toEqual(['The file uses format version 7. This app reads version 1.']);
    expect(store.list().map((c) => c.title)).toEqual(['Ring', 'Pasted']);
  });

  it('refuses files that are too large or not text, and caps the count', () => {
    const store = fresh();
    const r = importFiles(store, [
      { name: 'big.json', text: ' '.repeat(FILE_MAX + 1) },
      { name: 'odd.json', text: 5 as unknown as string },
    ]);
    expect(r.map((x) => x.errors[0])).toEqual([
      'The file is larger than 256 KB.',
      'The file could not be read.',
    ]);
    const many = Array.from({ length: IMPORT_MAX + 5 }, () => ({
      name: 'a.json',
      text: serializeCraft(good()),
    }));
    expect(importFiles(store, many)).toHaveLength(IMPORT_MAX);
  });
});

describe('export', () => {
  it('defaults to Documents/DivBelt/crafts and takes a set folder', () => {
    expect(exportFolder('', join('C:', 'Docs'))).toBe(join('C:', 'Docs', 'DivBelt', 'crafts'));
    expect(exportFolder('  D:\\Crafts ', 'C:\\Docs')).toBe('D:\\Crafts');
    expect(exportFolder(undefined, 'C:\\Docs')).toBe(join('C:\\Docs', 'DivBelt', 'crafts'));
  });

  it('writes a file that imports back, and never overwrites', async () => {
    const folder = join(temp(), 'nested', 'crafts');
    const a = await exportCraft(folder, good());
    const b = await exportCraft(folder, good());
    expect(a).toEqual({ ok: true, path: join(folder, 'ring.json'), error: null });
    expect(b.path).toBe(join(folder, 'ring-2.json'));
    expect(readdirSync(folder).sort()).toEqual(['ring-2.json', 'ring.json']);
    expect(parseCraftText(readFileSync(a.path!, 'utf8'), NOW)).toEqual({ ok: true, craft: good() });
  });

  it('refuses a relative or empty folder', async () => {
    expect((await exportCraft('crafts', good())).ok).toBe(false);
    expect((await exportCraft(' ', good())).error).toMatch(/full folder path/);
  });

  it('says when the folder cannot be written', async () => {
    const dir = temp();
    await exportCraft(dir, { ...good(), title: 'blocker' });
    const r = await exportCraft(join(dir, 'blocker.json'), good());
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/^The file could not be written: /);
  });
});
