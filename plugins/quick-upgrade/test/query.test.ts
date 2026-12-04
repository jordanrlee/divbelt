import { describe, expect, it } from 'vitest';
import type { BuildSnapshot } from '@divbelt/build';
import { resolveItem } from '@divbelt/data';
import { parseItem } from '@divbelt/item-parser';
import {
  MAX_FILTERS,
  minimumFor,
  ownValues,
  planStats,
  tradeBody,
  tradeUrl,
  wornWeights,
} from '../src/main/query';
import { planQuery, prepare, type Prepared, type UpgradeSettings } from '../src/main/upgrade';
import { defaultProfiles } from '../src/shared/profiles';
import type { StatWeight, UpgradeQuery } from '../src/shared/types';
import { builds, data, itemText } from './helpers';

const SETTINGS: UpgradeSettings = { minPercent: 105, capLevel: true, status: 'securable' };

function plan(name: string, choice: string, build: BuildSnapshot | null = null, settings = SETTINGS) {
  const prepared = prepare(itemText(name), data) as Prepared;
  return planQuery({
    prepared,
    choice,
    profiles: defaultProfiles(),
    build,
    settings,
    league: 'Standard',
    data,
  });
}
const query = (r: ReturnType<typeof plan>): UpgradeQuery => {
  if ('error' in r) throw new Error(r.error);
  return r.query;
};
const filter = (id: string, weight: number) => ({ id, value: { weight }, disabled: false });

describe('weighted query builder', () => {
  it('builds the exact search for a rare body armour', () => {
    const q = query(plan('rare-body-armour', 'balanced'));
    expect(q.currentSum).toBe(79.1);
    expect(q.minimum).toBe(83.1);
    expect(q.body).toEqual({
      query: {
        status: { option: 'securable' },
        stats: [
          {
            type: 'weight',
            value: { min: 83.1 },
            filters: [
              filter('explicit.stat_3299347043', 0.25),
              filter('explicit.stat_4220027924', 0.45),
              filter('explicit.stat_3372524247', 0.45),
              filter('explicit.stat_1671376347', 0.45),
            ],
          },
        ],
        filters: {
          type_filters: {
            filters: { category: { option: 'armour.chest' }, rarity: { option: 'nonunique' } },
          },
        },
      },
      sort: { price: 'asc' },
    });
  });

  it('builds the exact search for hybrid boots, capped at the build level', () => {
    const q = query(plan('rare-boots-hybrid-advanced', 'balanced', builds['maxroll-ix9r0wd9']!));
    expect(q.stats.map((s) => [s.label, s.weight, s.value])).toEqual([
      ['#% increased Movement Speed', 3.5, 25],
      ['+# to maximum Life', 0.25, 134],
      ['+#% to Fire Resistance', 0.45, 31],
      ['#% increased Armour', 0.5, 24],
    ]);
    // 25 * 3.5 + 134 * 0.25 + 31 * 0.45 + 24 * 0.5
    expect(q.currentSum).toBe(146.95);
    expect(q.body).toEqual({
      query: {
        status: { option: 'securable' },
        stats: [
          {
            type: 'weight',
            value: { min: 154.3 },
            filters: [
              filter('explicit.stat_2250533757', 3.5),
              filter('explicit.stat_3299347043', 0.25),
              filter('explicit.stat_3372524247', 0.45),
              filter('explicit.stat_2866361420', 0.5),
            ],
          },
        ],
        filters: {
          type_filters: {
            filters: { category: { option: 'armour.boots' }, rarity: { option: 'nonunique' } },
          },
          req_filters: { filters: { lvl: { max: 87 } } },
        },
      },
      sort: { price: 'asc' },
    });
  });

  it('keeps only stats the base can roll, plus the stats the item has', () => {
    const q = query(plan('magic-ring', 'balanced'));
    expect(q.stats.map((s) => s.label)).toEqual([
      '#% increased Movement Speed',
      '+# to maximum Life',
      '+#% to Fire Resistance',
    ]);
    expect(q.stats[2]!.value).toBeNull();
  });

  it('leaves out stats the category does not allow', () => {
    const q = query(plan('rare-body-armour', 'balanced'));
    expect(q.stats.some((s) => s.label.includes('Movement Speed'))).toBe(false);
  });

  it('uses the minimum score setting and a floor of 1 for items that score nothing', () => {
    expect(query(plan('rare-body-armour', 'balanced', null, { ...SETTINGS, minPercent: 100 })).minimum).toBe(
      79.1,
    );
    expect(minimumFor(0, 105)).toBe(1);
    expect(minimumFor(10, 133)).toBe(13.3);
    expect(minimumFor(10.01, 105)).toBe(10.6);
  });

  it('explains items it cannot search and choices it cannot use', () => {
    expect(prepare(itemText('currency-divine'), data)).toEqual({
      error: 'Quick upgrade works on weapons, armour, jewellery and jewels.',
    });
    expect(prepare('not an item', data)).toEqual({ error: 'That is not an item.' });
    expect('error' in prepare(itemText('unidentified-rare'), data)).toBe(true);
    expect(plan('rare-body-armour', 'build')).toEqual({
      error: 'Import a build first. From build weighs the item your build wears.',
    });
    expect(plan('rare-body-armour', 'gone')).toEqual({
      error: 'That profile no longer exists. Pick another one.',
    });
  });

  it('caps the search at the filter limit and counts what it leaves out', () => {
    const r = resolveItem(parseItem(itemText('rare-body-armour')), data);
    const many: StatWeight[] = Array.from({ length: 40 }, (_x, i) => ({
      ids: [`explicit.stat_${9000 + i}`],
      label: `Stat ${i}`,
      weight: 1,
    }));
    const life: StatWeight = { ids: ['explicit.stat_3299347043'], label: 'Life', weight: 0.25 };
    const planned = planStats([...many, life], r, 'armour.chest', null);
    expect(planned.stats).toHaveLength(MAX_FILTERS);
    expect(planned.dropped).toBe(6);
    expect(planned.stats[0]!.label).toBe('Life');
    expect(planned.currentSum).toBe(30.5);
  });
});

describe('the own weighted sum of an item', () => {
  it('adds every counted line of a stat, such as hybrid life', () => {
    const own = ownValues(resolveItem(parseItem(itemText('rare-boots-hybrid-advanced')), data));
    expect(own.get('stat_3299347043')).toBe(134);
    expect(own.get('stat_2250533757')).toBe(25);
  });

  it('leaves implicit mods out, as the explicit filters do', () => {
    const own = ownValues(resolveItem(parseItem(itemText('magic-ring')), data));
    expect(own.has('stat_3372524247')).toBe(false);
    expect(own.get('stat_3299347043')).toBe(32);
  });
});

describe('from build', () => {
  const build = builds['maxroll-ix9r0wd9']!;
  const withBoots: BuildSnapshot = {
    ...build,
    equipment: { ...build.equipment, boots: { ...build.equipment.boots!, base: 'Iron Greaves' } },
  };

  it('weighs each stat of the worn item so it counts 100', () => {
    const w = wornWeights(withBoots.equipment.boots!, 'armour', data);
    expect(w).toContainEqual({
      ids: ['explicit.stat_2250533757'],
      label: '#% increased Movement Speed',
      weight: 4,
    });
    expect(w).toContainEqual({
      ids: ['explicit.stat_3299347043'],
      label: '+# to maximum Life',
      weight: 0.962,
    });
  });

  it('builds the search from the worn boots and scores the hovered boots with it', () => {
    const q = query(plan('rare-boots-hybrid-advanced', 'build', withBoots));
    expect(q.profileName).toBe('From build');
    expect(q.reason).toBe('Weights from your boots: Morbid Trail');
    expect(q.stats.find((s) => s.label === '#% increased Movement Speed')).toMatchObject({
      weight: 4,
      value: 25,
    });
  });

  it('says when the build wears nothing of that category', () => {
    expect(plan('rare-boots-hybrid-advanced', 'build', build)).toEqual({
      error: 'Your build wears no boots to compare with.',
    });
  });

  it('writes the level requirement only when there is one', () => {
    const body = tradeBody({ stats: [], minimum: 1, category: 'jewel', maxLevel: null, status: 'online' });
    expect(JSON.stringify(body)).not.toContain('req_filters');
  });
});

describe('trade site link', () => {
  it('puts the encoded league and the search JSON in the browser link', () => {
    expect(tradeUrl('Rise of the Abyssal', { query: { a: 1 } })).toBe(
      'https://www.pathofexile.com/trade2/search/poe2/Rise%20of%20the%20Abyssal?q=%7B%22query%22%3A%7B%22a%22%3A1%7D%7D',
    );
  });
});
