import { describe, expect, it } from 'vitest';
import { NOT_AN_ITEM, readItemText } from '../src/shared/item';
import { fixtureCatalog } from './helpers';
import { ARMOUR_TEXT, RING_TEXT, RUNE_TEXT } from './items';

const cat = fixtureCatalog();

describe('readItemText', () => {
  it('plans the slot, sockets and socketed augments of a copied item', () => {
    const res = readItemText(ARMOUR_TEXT, cat.augments);
    expect(res).toEqual({
      kind: 'plan',
      plan: {
        slot: 'Body Armour',
        sockets: ['RuneFire', 'RuneFire', 'RuneLightningLesser'],
        item: {
          name: 'Grim Shell',
          baseType: 'Full Plate',
          rarity: 'rare',
          socketLines: ['+28% to Fire Resistance', '+10% to Lightning Resistance'],
          unknownLines: 0,
        },
        compare: [],
      },
    });
  });

  it('uses the slot default when the item shows no sockets', () => {
    const text = ARMOUR_TEXT.replace('Sockets: S S S\n--------\n', '');
    const res = readItemText(text, cat.augments);
    expect(res.kind === 'plan' && res.plan.sockets).toEqual(['RuneFire', 'RuneFire']);
    expect(res.kind === 'plan' && res.plan.item?.unknownLines).toBe(1);
  });

  it('looks up a copied augment by name', () => {
    expect(readItemText(RUNE_TEXT, cat.augments)).toEqual({ kind: 'augment', name: 'Greater Desert Rune' });
  });

  it('explains items that take no augments and text that is no item', () => {
    expect(readItemText(RING_TEXT, cat.augments)).toEqual({
      kind: 'problem',
      problem: 'Rings cannot hold augments.',
    });
    expect(readItemText('hello', cat.augments)).toEqual({ kind: 'problem', problem: NOT_AN_ITEM });
  });
});
