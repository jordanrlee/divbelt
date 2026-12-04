import { describe, expect, it } from 'vitest';
import {
  buildCatalog,
  KNOWN_RELICS,
  KNOWN_TABLETS,
  modOptions,
  WAYSTONE_NOISE,
  type ModOption,
} from '../src/shared/catalog';
import { stripTags } from '../src/shared/tokens';
import { MODS } from './fixtures';

/** Every line an item of this domain can show, with sample numbers in place of ranges. */
const shownLines = (domain: string) =>
  MODS.filter((m) => m.domain === domain && m.text).flatMap((m) =>
    m.text
      .split('\n')
      .map((l) => ({ id: m.id, line: stripTags(l).replace(/\((-?[\d.]+)-(-?[\d.]+)\)/g, '$1') })),
  );

const byText = (list: ModOption[], text: string) => list.find((o) => o.text === text)!;

describe('modOptions', () => {
  const waystone = modOptions(MODS, 'area', WAYSTONE_NOISE);

  it('groups tiers by main line and skips mods without text or with other generations', () => {
    expect(waystone).toHaveLength(8);
    const fire = byText(waystone, 'Monsters deal #% of Damage as Extra Fire');
    expect(fire.range).toEqual([5, 14]);
    expect(fire.tags).toEqual(['map_key_high', 'map_key_low']);
    expect(fire.affix).toBe('prefix');
    expect(waystone.some((o) => o.text.includes('odd'))).toBe(false);
  });

  it('lists prefixes before suffixes, each sorted by text', () => {
    const affixes = waystone.map((o) => o.affix);
    expect(affixes.indexOf('suffix')).toBeGreaterThan(affixes.lastIndexOf('prefix'));
  });

  it('gives each mod a fragment that hits only items with that mod', () => {
    const lines = shownLines('area');
    for (const o of waystone) {
      const re = new RegExp(o.token, 'i');
      const own = MODS.filter(
        (m) =>
          m.domain === 'area' &&
          stripTags(m.text.split('\n')[0]!).replace(/\(-?[\d.]+--?[\d.]+\)/g, '#') === o.text,
      );
      const hits = new Set(lines.filter((l) => re.test(l.line)).map((l) => l.id));
      expect([...hits].sort()).toEqual(own.map((m) => m.id).sort());
      for (const n of WAYSTONE_NOISE) expect(re.test(n)).toBe(false);
    }
  });

  it('marks whether the first number comes before the fragment', () => {
    expect(byText(waystone, 'Monsters deal #% of Damage as Extra Fire').numberFirst).toBe(true);
    expect(byText(waystone, 'Monster Damage Penetrates #% Elemental Resistances').numberFirst).toBe(false);
    expect(byText(waystone, 'Area has patches of Ignited Ground').numberFirst).toBeNull();
    expect(byText(waystone, '-#% maximum Player Resistances').range).toEqual([3, 4]);
  });
});

describe('buildCatalog', () => {
  it('builds all lists and falls back to known tablet and relic bases', () => {
    const c = buildCatalog(MODS, []);
    expect(c.waystone).toHaveLength(8);
    expect(c.tablet).toHaveLength(6);
    expect(c.relic).toHaveLength(5);
    expect(c.tabletTypes).toHaveLength(KNOWN_TABLETS.length);
    expect(c.tabletTypes.find((t) => t.tag === 'tower_augment_map_boss')).toEqual({
      tag: 'tower_augment_map_boss',
      label: 'Overseer Tablet',
      word: 'overseer',
    });
    expect(KNOWN_RELICS.map((r) => r.name)).toContain('Urn Relic');
  });

  it('uses tablet bases from the game data when it has them', () => {
    const c = buildCatalog(MODS, [
      { name: 'Breach Tablet', itemClass: 'TowerAugmentation', tags: ['tower_augment_breach', 'default'] },
    ]);
    expect(c.tabletTypes).toEqual([{ tag: 'tower_augment_breach', label: 'Breach Tablet', word: 'breach' }]);
  });

  it('keeps decimal ranges and tells apart lines that contain each other', () => {
    const c = buildCatalog(MODS, []);
    expect(byText(c.relic, '+# metres to Dodge Roll distance').range).toEqual([0.3, 0.7]);
    const one = byText(c.tablet, 'Map contains an additional Shrine');
    const many = byText(c.tablet, 'Map contains # additional Shrines');
    expect(new RegExp(one.token, 'i').test('Map contains an additional Shrine')).toBe(true);
    expect(new RegExp(one.token, 'i').test('Map contains 2 additional Shrines')).toBe(false);
    expect(new RegExp(many.token, 'i').test('Map contains an additional Shrine')).toBe(false);
    expect(many.tags).toEqual(['tower_augment_map_boss']);
  });
});
