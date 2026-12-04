import { describe, expect, it } from 'vitest';
import { priceOf, rowFromText } from '../src/main/price';
import type { ScanItem } from '../src/shared/types';
import { itemText, prices } from './helpers';

const row = (name: string, merge = true, p = prices()) => {
  const r = rowFromText(itemText(name), { id: 'id-1', now: 5, merge, prices: p });
  if ('error' in r) throw new Error(r.error);
  return r.row;
};

describe('rowFromText on item fixtures', () => {
  it.each([
    ['currency-divine', 'Divine Orb', 1, 1],
    ['currency-stack-commas', 'Shard of Regal Orb', 1234, 0.001],
    ['omen', 'Omen of Whittling', 1, 0.5],
    ['rune', 'Greater Desert Rune', 3, 0.02],
    ['soul-core', 'Soul Core of Tacati', 1, 0.3],
    ['pinnacle-key', 'Ancient Crisis Fragment', 2, 2],
    ['waystone', 'Waystone (Tier 15)', 1, 0.01],
  ])('prices %s by its base', (fixture, base, count, unit) => {
    const r = row(fixture);
    expect(r).toMatchObject({ baseType: base, count, unit, addedAt: 5 });
  });

  it('prices uniques by name, base and corruption', () => {
    expect(row('unique-helmet-corrupted')).toMatchObject({
      name: 'Crown of Thorns',
      corrupted: true,
      unit: 0.4,
      key: 'id-1',
    });
    expect(row('unique-charm').unit).toBe(0.05);
  });

  it.each([
    'rare-body-armour',
    'magic-ring',
    'unidentified-rare',
    'relic',
    'tablet',
    'skill-gem',
    'normal-base',
  ])('lists %s without a price', (fixture) => {
    expect(row(fixture).unit).toBeNull();
  });

  it('merges stackable items by key and keeps other items on their own row', () => {
    expect(row('currency-divine').key).toBe('currency||Divine Orb|');
    expect(row('currency-divine', false).key).toBe('id-1');
    expect(row('rare-body-armour').key).toBe('id-1');
  });

  it('adds items without prices when prices are missing', () => {
    const r = rowFromText(itemText('currency-divine'), { id: 'x', now: 0, merge: true, prices: null });
    expect('row' in r && r.row.unit).toBeNull();
  });

  it('reports text that is not an item', () => {
    expect(rowFromText('Item Class: Nope', { id: 'x', now: 0, merge: true, prices: null })).toEqual({
      error: 'That is not an item.',
    });
  });
});

describe('priceOf', () => {
  const base: Pick<ScanItem, 'name' | 'baseType' | 'rarity' | 'kind' | 'corrupted'> = {
    name: null,
    baseType: 'Divine Orb',
    rarity: 'currency',
    kind: 'currency',
    corrupted: false,
  };

  it('needs a name for uniques and a positive price', () => {
    expect(priceOf({ ...base, rarity: 'unique', baseType: 'Crude Helm' }, prices())).toBeNull();
    expect(
      priceOf({ ...base, rarity: 'unique', name: 'Crown of Thorns', baseType: 'Crude Helm' }, prices()),
    ).toBe(0.1);
    expect(priceOf({ ...base, baseType: 'Unknown Orb' }, prices())).toBeNull();
    const zero = prices({
      entries: [
        {
          id: 'divine',
          name: 'Divine Orb',
          baseType: null,
          category: 'Currency',
          group: 'Currency',
          detailsId: null,
          value: 0,
          volume: null,
          listings: null,
          change: null,
          sparkline: [],
          icon: null,
          corrupted: false,
        },
      ],
    });
    expect(priceOf(base, zero)).toBeNull();
  });
});
