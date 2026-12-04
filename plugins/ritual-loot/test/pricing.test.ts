import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { defaultsOf, validateManifest } from '@divbelt/core';
import type { PriceEntry } from '@divbelt/economy';
import { manifest } from '../src/shared/manifest';
import { catalogueSpecs, type UniqueInfo } from '../src/shared/catalogue';
import { listed, lit, sortItems, tierOf, totalValue, withTiers } from '../src/shared/pricing';
import { DEFAULT_SETTINGS, type ResultItem } from '../src/shared/types';

const entry = (name: string, group: string, value: number, extra: Partial<PriceEntry> = {}): PriceEntry => ({
  id: name,
  name,
  baseType: null,
  category: group,
  group,
  detailsId: null,
  value,
  volume: null,
  listings: 10,
  change: null,
  sparkline: [],
  icon: `https://web.poecdn.com/gen/image/${encodeURIComponent(name)}.png`,
  corrupted: false,
  ...extra,
});

const unique = (name: string, itemClass: string, width: number, height: number): UniqueInfo => ({
  name,
  itemClass,
  width,
  height,
  icon: `Art/2DItems/${name.replace(/\W/g, '')}.dds`,
});

describe('catalogue', () => {
  const entries = [
    entry('Omen of Light', 'Ritual', 2.5),
    entry('An Audience with the King', 'Ritual', 1.2),
    entry('Divine Orb', 'Currency', 1),
    entry('Mageblood', 'UniqueAccessories', 240, { category: 'Belt', listings: 3 }),
    entry('Mageblood', 'UniqueAccessories', 400, { category: 'Belt', corrupted: true, listings: 50 }),
    entry('Quill Rain', 'UniqueWeapons', 0.01, { category: 'Bow', icon: null }),
    entry('From Nothing', 'UniqueJewels', 3, { category: 'Jewel' }),
  ];
  const uniques = [
    unique('Mageblood', 'Belt', 2, 1),
    unique('Quill Rain', 'Bow', 2, 4),
    unique('Rathpith Globe', 'Focus', 2, 2),
    unique('Mystery', 'Shield', 0, 0),
  ];
  const specs = catalogueSpecs(entries, uniques);
  const get = (n: string) => specs.find((s) => s.name === n);

  it('takes omens and ritual items as one-cell rewards', () => {
    expect(get('Omen of Light')).toMatchObject({ category: 'Omen', width: 1, height: 1, value: 2.5 });
    expect(get('An Audience with the King')).toMatchObject({ category: 'Ritual', width: 1, height: 1 });
    expect(get('Divine Orb')).toBeUndefined();
  });

  it('prices a unique from its uncorrupted entry and sizes it from the game data', () => {
    expect(get('Mageblood')).toMatchObject({ category: 'Unique', width: 2, height: 1, value: 240 });
    expect(get('Mageblood')!.icon).toContain('web.poecdn.com');
  });

  it('falls back to the game art when the price has no icon', () => {
    expect(get('Quill Rain')).toMatchObject({
      icon: 'Art/2DItems/QuillRain.dds',
      width: 2,
      height: 4,
      value: 0.01,
    });
  });

  it('adds unpriced uniques so they are not mistaken for priced ones', () => {
    expect(get('Rathpith Globe')).toMatchObject({ value: null, width: 2, height: 2 });
    expect(get('Mystery')).toMatchObject({ width: 0, height: 0 });
  });

  it('leaves out rewards the window never offers and lists each name once', () => {
    expect(get('From Nothing')).toBeUndefined();
    expect(specs.filter((s) => s.name === 'Mageblood')).toHaveLength(1);
  });
});

const item = (name: string, value: number | null, confident = true, confidence = 0.8): ResultItem => ({
  key: name,
  name,
  category: 'Unique',
  icon: '',
  value,
  confidence,
  confident,
  alternatives: [],
  cells: { col: 0, row: 0, w: 1, h: 1 },
  box: { x: 0, y: 0, width: 10, height: 10 },
  tier: null,
});

describe('pricing and highlights', () => {
  it('lights up from the threshold in exalted orbs, divine items in the stronger tier', () => {
    expect(tierOf(0.1, 500, 50)).toBe('valuable');
    expect(tierOf(0.09, 500, 50)).toBeNull();
    expect(tierOf(1, 500, 50)).toBe('divine');
    expect(tierOf(null, 500, 50)).toBeNull();
    expect(tierOf(0, 500, 1)).toBeNull();
  });

  it('uses a fallback rate when the league rate is missing', () => {
    expect(tierOf(1, 0, 50)).toBe('divine');
    expect(tierOf(0.5, 0, 50)).toBeNull();
  });

  it('never lights up an unsure match', () => {
    const items = withTiers([item('Sure', 5), item('Unsure', 5, false)], 400, DEFAULT_SETTINGS);
    expect(items.map((i) => i.tier)).toEqual(['divine', null]);
    expect(lit(items, DEFAULT_SETTINGS).map((i) => i.name)).toEqual(['Sure']);
    expect(lit(items, { ...DEFAULT_SETTINGS, highlights: false })).toEqual([]);
  });

  it('sorts by price, unpriced last, then by confidence', () => {
    const sorted = sortItems([item('A', null), item('B', 1), item('C', 3), item('D', 1, true, 0.95)]);
    expect(sorted.map((i) => i.name)).toEqual(['C', 'D', 'B', 'A']);
  });

  it('hides unsure matches when asked and totals the sure ones', () => {
    const items = [item('A', 2), item('B', 3, false), item('C', null)];
    expect(listed(items, { ...DEFAULT_SETTINGS, showUncertain: false }).map((i) => i.name)).toEqual([
      'A',
      'C',
    ]);
    expect(listed(items, DEFAULT_SETTINGS)).toHaveLength(3);
    expect(totalValue(items)).toBe(2);
  });
});

describe('manifest', () => {
  it('is valid and its settings defaults match the code defaults', () => {
    expect(validateManifest(manifest)).toEqual([]);
    expect(defaultsOf(manifest.settings!)).toEqual(DEFAULT_SETTINGS);
  });

  it('uses a scan key no other tool claims by default', () => {
    const root = fileURLToPath(new URL('../../', import.meta.url));
    const others = readdirSync(root)
      .filter((d) => d !== 'ritual-loot')
      .flatMap((d) => {
        try {
          return [readFileSync(`${root}${d}/src/shared/manifest.ts`, 'utf8')];
        } catch {
          return [];
        }
      });
    expect(others.length).toBeGreaterThan(10);
    const key = manifest.hotkeys![0]!.default!;
    expect(others.filter((t) => t.includes(`default: '${key}'`))).toEqual([]);
  });
});
