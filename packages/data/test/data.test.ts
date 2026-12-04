import { mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HttpClient } from '@divbelt/net';
import { parseItem } from '@divbelt/item-parser';
import { DataUnavailableError, RepoeStore } from '../src/store';
import {
  BaseIndex,
  currencyNames,
  ModIndex,
  REPOE_PATHS,
  resolveItem,
  StatMatcher,
  type RawBaseItem,
  type RawMod,
  type RawStatDescription,
} from '../src';

const fx = <T>(name: string): T => JSON.parse(readFileSync(join(__dirname, 'fixtures', name), 'utf8')) as T;
const bases = new BaseIndex(fx<Record<string, RawBaseItem>>('base_items.json'));
const mods = new ModIndex(fx<Record<string, RawMod>>('mods.json'));
const stats = new StatMatcher(fx<RawStatDescription[]>('stat_descriptions.json'));
const item = (name: string) =>
  parseItem(readFileSync(join(__dirname, '../../item-parser/test/fixtures', `${name}.txt`), 'utf8'));

describe('StatMatcher', () => {
  it('finds the trade id for each mod kind', () => {
    const life = { template: '+# to maximum Life', values: [90], kind: 'explicit' as const };
    expect(stats.match(life, 'armour')?.tradeId).toBe('explicit.stat_3299347043');
    expect(stats.match({ ...life, kind: 'implicit' }, 'armour')?.tradeId).toBe('implicit.stat_3299347043');
    expect(stats.match({ ...life, kind: 'fractured' }, 'armour')?.tradeId).toBe('fractured.stat_3299347043');
    expect(stats.match({ template: 'Nothing like this', values: [], kind: 'explicit' }, 'armour')).toBeNull();
  });

  it('prefers the local stat on weapons and armour, and the global one elsewhere', () => {
    const variant = {
      condition: [{}],
      format: ['+#'],
      index_handlers: [[]],
      string: '{0} to Accuracy Rating',
    };
    const m = new StatMatcher([
      {
        English: [variant],
        ids: ['accuracy_rating'],
        trade_stats: [{ id: 'explicit.global', text: '', type: 'explicit' }],
      },
      {
        English: [variant],
        ids: ['local_accuracy_rating'],
        trade_stats: [{ id: 'explicit.local', text: '', type: 'explicit' }],
      },
    ]);
    const acc = { template: '+# to Accuracy Rating', values: [82], kind: 'explicit' as const };
    expect(m.match(acc, 'weapon')?.tradeId).toBe('explicit.local');
    expect(m.match(acc, 'jewellery')?.tradeId).toBe('explicit.global');
  });

  it('negates values of "reduced" wordings', () => {
    const m = stats.match(
      { template: '#% reduced Movement Speed', values: [10], kind: 'explicit' },
      'armour',
    );
    expect(m).toMatchObject({ tradeId: 'explicit.stat_2250533757', values: [-10] });
    const inc = stats.match(
      { template: '#% increased Movement Speed', values: [10], kind: 'explicit' },
      'armour',
    );
    expect(inc?.values).toEqual([10]);
  });

  it('matches regardless of the sign printed on the value', () => {
    const m = stats.match(
      { template: '-#% to Chaos Resistance', values: [-10], kind: 'explicit' },
      'jewellery',
    );
    expect(m).toMatchObject({ tradeId: 'explicit.stat_2923486259', values: [-10] });
  });

  it('uses sanctum stats for relics and augment stats for runes', () => {
    expect(
      stats.match({ template: '#% increased Honour restored', values: [6], kind: 'explicit' }, 'relic')
        ?.tradeId,
    ).toBe('sanctum.stat_1583320325');
    expect(
      stats.match({ template: 'Adds # to # Fire Damage', values: [4, 7], kind: 'rune' }, 'weapon')?.tradeId,
    ).toMatch(/^rune\./);
  });
});

describe('BaseIndex and ModIndex', () => {
  it('finds bases by name and inside magic names, longest first', () => {
    expect(bases.get("Falconer's Jacket")?.itemClass).toBe('Body Armour');
    expect(bases.fromMagicName('Healthy Ruby Ring of the Lynx')?.name).toBe('Ruby Ring');
    expect(bases.fromMagicName('Concentrated Ultimate Life Flask of the Spark')?.name).toBe(
      'Ultimate Life Flask',
    );
    expect(bases.fromMagicName('Rubyish Thing')).toBeUndefined();
  });

  it("keeps each base's mod domain and finds bases only uniques use", () => {
    expect(bases.get('Ruby Ring')?.domain).toBe('item');
    expect(bases.get('Ultimate Life Flask')?.domain).toBe('flask');
    const raw = fx<Record<string, RawBaseItem>>('base_items.json');
    const ring = Object.values(raw).find((b) => b.name === 'Ruby Ring')!;
    const only = new BaseIndex({ x: { ...ring, name: 'Timeless Ring', release_state: 'unique_only' } });
    expect(only.get('Timeless Ring')).toBeUndefined();
    expect(only.all()).toEqual([]);
    expect(only.forUnique('Timeless Ring')?.itemClass).toBe('Ring');
  });

  it('indexes released currency with its description', () => {
    const c = currencyNames(fx<Record<string, RawBaseItem>>('base_items.json'));
    expect(c.get('Divine Orb')).toMatchObject({
      name: 'Divine Orb',
      description: 'Randomises the numeric values of modifiers on an item',
    });
    expect(c.has('Ruby Ring')).toBe(false);
  });

  it('applies the first matching spawn-weight tag', () => {
    const life = mods.all().find((m) => m.type === 'IncreasedLife' && m.generation === 'prefix')!;
    expect(ModIndex.weightFor(life, ['ring', 'default'])).toBeGreaterThan(0);
    expect(ModIndex.weightFor(life, ['wand', 'default'])).toBe(0);
    expect(ModIndex.weightFor(life, ['nothing'])).toBe(0);
  });
});

describe('resolveItem', () => {
  it('resolves the base and every mod of real-format items', () => {
    const r = resolveItem(item('rare-body-armour'), { bases, stats });
    expect(r.base?.name).toBe("Falconer's Jacket");
    expect(r.unmatched).toEqual([]);
    expect(resolveItem(item('magic-ring'), { bases, stats }).base?.name).toBe('Ruby Ring');
  });

  it('reports mods with no trade stat', () => {
    const r = resolveItem(item('unique-jewel'), { bases, stats });
    expect(r.unmatched.map((m) => m.text)).toEqual([
      'Allocates Precise Point',
      'Allocates Resolute Technique',
    ]);
  });

  it('matches every fixture mod except option stats and lines with no trade stat', () => {
    const dir = join(__dirname, '../../item-parser/test/fixtures');
    const missing = readdirSync(dir)
      .map((f) => resolveItem(parseItem(readFileSync(join(dir, f), 'utf8')), { bases, stats }))
      .flatMap((r) => r.unmatched.map((m) => m.text));
    expect(missing.sort()).toEqual([
      "Adds an Expedition Encounter to Maps within the Tower's range",
      'Allocates Precise Point',
      'Allocates Resolute Technique',
      'Area has patches of Burning Ground',
      'Other Monsters cannot take their own Damage',
    ]);
  });
});

describe('RepoeStore', () => {
  const files: Record<string, unknown> = {
    base_items: fx('base_items.json'),
    mods: fx('mods.json'),
    stat_descriptions: fx('stat_descriptions.json'),
    map_stat_descriptions: [],
    endgame_map_stat_descriptions: [],
    tablet_stat_descriptions: [],
    sanctum_relic_stat_descriptions: [],
    item_classes: { Ring: { category: null, category_id: null, name: 'Rings' } },
    uniques: {},
    world_areas: {
      G1_1: {
        act: 1,
        area_level: 1,
        connections: [],
        has_waypoint: false,
        id: 'G1_1',
        is_town: false,
        name: 'The Riverbank',
        tags: [],
      },
    },
  };
  const byPath = new Map(Object.entries(REPOE_PATHS).map(([k, p]) => [p, k]));

  function server(mode: { down?: boolean } = {}) {
    const hits: string[] = [];
    const fetch = async (url: string, init?: RequestInit) => {
      hits.push(url);
      if (mode.down) throw new Error('offline');
      const path = url.replace('https://repoe.test/', '');
      if (path === '') return new Response('<title>RePoE - PoE2 version 9.9.9</title>', { status: 200 });
      const name = byPath.get(path)!;
      const etag = `"${name}-1"`;
      if ((init?.headers as Record<string, string>)['If-None-Match'] === etag)
        return new Response(null, { status: 304 });
      return new Response(JSON.stringify(files[name]), { status: 200, headers: { etag } });
    };
    return { fetch, hits };
  }

  it('downloads, caches, then serves from cache while fresh', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'divbelt-repoe-'));
    const s = server();
    let t = 1_000;
    const store = new RepoeStore(
      dir,
      new HttpClient({ fetch: s.fetch, sleep: async () => {} }),
      'https://repoe.test/',
      () => t,
    );
    const data = await store.load();
    expect(data.version).toBe('9.9.9');
    expect(data.bases.get("Falconer's Jacket")).toBeDefined();
    expect(data.areas.get('G1_1')?.name).toBe('The Riverbank');
    expect(store.status.source).toBe('network');
    const first = s.hits.length;

    t += 60_000;
    await new RepoeStore(dir, new HttpClient({ fetch: s.fetch }), 'https://repoe.test/', () => t).load();
    expect(s.hits.length).toBe(first);

    t += 2 * 24 * 60 * 60 * 1000;
    const again = new RepoeStore(dir, new HttpClient({ fetch: s.fetch }), 'https://repoe.test/', () => t);
    await again.load();
    expect(s.hits.length).toBeGreaterThan(first);
    expect(again.status.source).toBe('network');
  });

  it('falls back to the cache when offline, and fails without one', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'divbelt-repoe-'));
    const http = (f: ReturnType<typeof server>) =>
      new HttpClient({ fetch: f.fetch, retries: 0, sleep: async () => {} });
    await new RepoeStore(dir, http(server()), 'https://repoe.test/').load();
    const offline = new RepoeStore(dir, http(server({ down: true })), 'https://repoe.test/');
    const data = await offline.load({ refresh: true });
    expect(data.bases.size).toBeGreaterThan(0);
    expect(offline.status).toMatchObject({ source: 'cache' });
    expect(offline.status.error).toContain('offline');

    const empty = mkdtempSync(join(tmpdir(), 'divbelt-repoe-'));
    await expect(
      new RepoeStore(empty, http(server({ down: true })), 'https://repoe.test/').load(),
    ).rejects.toThrow(DataUnavailableError);
  });
});
