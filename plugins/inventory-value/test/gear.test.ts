import { describe, expect, it } from 'vitest';
import { buildRowPrefix, gearRows, scanItemsOf } from '../src/main/gear';
import { gearBuild, prices } from './helpers';

describe('build gear rows', () => {
  it('prices uniques by name and base and socketed runes by name, in slot order', () => {
    const rows = gearRows(gearBuild(), prices());
    expect(rows.map((r) => [r.label, r.name ?? r.baseType, r.count, r.unit, r.note])).toEqual([
      ['Helmet', 'Crown of Thorns', 1, 0.4, null],
      ['Body armour', 'Doom Shell', 1, null, 'Rare and magic items have no market price'],
      ['Flask 1', 'Ultimate Life Flask', 1, null, 'Rare and magic items have no market price'],
      ['Jewel', 'Kraken Breath', 1, null, 'Rare and magic items have no market price'],
      ['Socketed', 'Greater Desert Rune', 2, 0.02, null],
    ]);
    expect(rows.map((r) => r.kind)).toEqual(['armour', 'armour', 'flask', 'jewel', 'socketable']);
  });

  it('keeps every row unpriced, with the reason, before prices load', () => {
    const rows = gearRows(gearBuild(), null);
    expect(rows.every((r) => r.unit === null && r.note === 'Prices are not loaded')).toBe(true);
  });

  it('says when a unique is not listed', () => {
    const b = gearBuild();
    b.equipment.helmet = { ...b.equipment.helmet!, name: 'Unknown Crown' };
    expect(gearRows(b, prices())[0]!.note).toBe('Not listed on poe.ninja');
  });

  it('turns rows into scan items that runes can merge into', () => {
    const b = gearBuild();
    const items = scanItemsOf(b, gearRows(b, prices()), 5);
    expect(items.every((i) => i.id.startsWith(buildRowPrefix(b)))).toBe(true);
    expect(items.filter((i) => i.key === i.id)).toHaveLength(4);
    expect(items[4]).toMatchObject({ rarity: 'currency', kind: 'socketable', count: 2, addedAt: 5 });
    expect(items[4]!.key).not.toBe(items[4]!.id);
  });
});
