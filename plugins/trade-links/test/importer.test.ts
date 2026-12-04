import { describe, expect, it } from 'vitest';
import { EXPORT_FORMAT, MAX_IMPORT, parseImport } from '../src/shared/importer';

const url = (id: string) => `https://www.pathofexile.com/trade2/search/poe2/Standard/${id}`;

const parsed = (text: string, league = 'Standard') => {
  const out = parseImport(text, league);
  if (!out.ok) throw new Error(out.error);
  return out.value;
};

describe('parseImport', () => {
  it('reads a plain list of name, url and folder', () => {
    const r = parsed(
      JSON.stringify([
        { name: 'Boots', url: url('a'), folder: 'Gear' },
        { name: 'Rings', url: url('b') },
      ]),
    );
    expect(r.skipped).toEqual([]);
    expect(r.rows).toEqual([
      { name: 'Boots', url: url('a'), folder: 'Gear', subfolder: null, favorite: false, spec: null },
      { name: 'Rings', url: url('b'), folder: null, subfolder: null, favorite: false, spec: null },
    ]);
  });

  it('reads the older link list with capitalized keys, categories and league placeholders', () => {
    const r = parsed(
      JSON.stringify([
        {
          Key: 'k1',
          LabelEn: 'Waystones',
          LabelPl: 'Kamienie',
          Url: 'https://www.pathofexile.com/trade2/search/poe2/{LEAGUE}/W1',
          Category: 'custom_link',
          IsDefault: false,
        },
        {
          Key: 'k2',
          LabelEn: 'Old path',
          Url: 'https://www.pathofexile.com/trade/search/poe2/Standard/O1',
          Category: 'Maps',
        },
      ]),
      'Runes of Aldur',
    );
    expect(r.rows.map((x) => [x.name, x.url, x.folder])).toEqual([
      ['Waystones', 'https://www.pathofexile.com/trade2/search/poe2/Runes%20of%20Aldur/W1', 'Custom link'],
      ['Old path', url('O1'), 'Maps'],
    ]);
  });

  it('reads its own export with subfolders, favorites and saved searches', () => {
    const spec = {
      name: null,
      type: 'Jacket',
      rarity: 'nonunique',
      corrupted: null,
      itemLevelMin: null,
      onlineOnly: true,
      stats: [{ id: 'explicit.stat_1', text: '+1 to Life', enabled: true, min: 1, max: null, value: 1 }],
    };
    const r = parsed(
      JSON.stringify({
        format: EXPORT_FORMAT,
        version: 1,
        exportedAt: '2026-01-01T00:00:00.000Z',
        links: [
          { name: 'A', url: url('a'), folder: 'Gear', subfolder: 'Boots', favorite: true, spec },
          { name: 'B', url: url('b'), spec: { stats: 'bad' } },
        ],
      }),
    );
    expect(r.rows[0]).toEqual({
      name: 'A',
      url: url('a'),
      folder: 'Gear',
      subfolder: 'Boots',
      favorite: true,
      spec,
    });
    expect(r.rows[1]!.spec).toBeNull();
  });

  it('skips bad rows and says why', () => {
    const r = parsed(
      JSON.stringify([
        'text',
        { name: 'No link' },
        { name: 'Elsewhere', url: 'https://example.com/trade2/search/poe2/Standard/x' },
        { url: url('c') },
        { name: 'Item page', url: 'https://www.pathofexile.com/trade2/about' },
        { name: 'Good', url: url('d') },
      ]),
    );
    expect(r.rows.map((x) => x.name)).toEqual(['Good']);
    expect(r.skipped).toEqual([
      { name: 'Entry 1', reason: 'It is not a link entry.' },
      { name: 'No link', reason: 'It has no link.' },
      { name: 'Elsewhere', reason: expect.stringContaining('Trade links start with') },
      { name: 'Entry 4', reason: 'It has no name.' },
      { name: 'Item page', reason: expect.stringContaining('Only search, exchange and bulk') },
    ]);
  });

  it('accepts one link object', () => {
    expect(parsed(JSON.stringify({ name: 'One', url: url('o') })).rows).toHaveLength(1);
  });

  it('rejects text that is not a link list', () => {
    expect(parseImport('', 'x')).toEqual({ ok: false, error: expect.stringContaining('Paste') });
    expect(parseImport('{nope', 'x')).toEqual({ ok: false, error: 'That is not valid JSON.' });
    expect(parseImport('{"a": 1}', 'x')).toEqual({
      ok: false,
      error: expect.stringContaining('list of links'),
    });
    expect(parseImport(JSON.stringify(Array(MAX_IMPORT + 1).fill({})), 'x').ok).toBe(false);
  });
});
