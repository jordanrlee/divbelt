import { describe, expect, it } from 'vitest';
import { effectFits, knownCategory, slotById, slotFromItemClass, SLOTS } from '../src/shared/slots';

/** Every category key and list target in the RePoE augment file of game version 0.5.5. */
const REPOE_CATEGORIES: Array<[string, string[]]> = [
  ['All', []],
  ['Armour', []],
  ['Body Armour', ['Body Armours']],
  ['Boots', ['Boots']],
  ['Bow', ['Bows']],
  ['Buckler', ['Bucklers']],
  ['Caster Weapon', []],
  ['Crossbow', ['Crossbows']],
  ['Crossbow Bow or Spear', []],
  ['Focus', ['Foci']],
  ['Gloves', ['Gloves']],
  ['Helmet', ['Helmets']],
  ['Maces or Talisman', []],
  ['Martial Or Caster Weapon', []],
  ['Martial Weapon', []],
  ['Martial Weapon Wand or Staff', []],
  ['One Hand Mace', ['One Hand Maces']],
  ['One Hand Mace or Quarterstaff', []],
  ['Quarterstaff', ['Quarterstaves']],
  ['Quarterstaff or Spear', []],
  ['Sceptre', ['Sceptres']],
  ['Shield', []],
  ['Shield or Buckler', []],
  ['Spear', ['Spears']],
  ['Staff', ['Staves']],
  ['Talisman', ['Talismans']],
  ['Two Hand Mace', ['Two Hand Maces']],
  ['Wand', ['Wands']],
  ['Wand or Staff', []],
];

const fitting = (category: string, classes: string[] = []) =>
  SLOTS.filter((s) => effectFits({ category, classes }, s.id)).map((s) => s.id);

describe('slots', () => {
  it('knows every category of the game data', () => {
    for (const [category, classes] of REPOE_CATEGORIES)
      expect(knownCategory(category, classes), category).toBe(true);
  });

  it('maps group categories to their item classes', () => {
    expect(fitting('Armour')).toEqual([
      'Body Armour',
      'Helmet',
      'Gloves',
      'Boots',
      'Shield',
      'Buckler',
      'Focus',
    ]);
    expect(fitting('Wand or Staff')).toEqual(['Wand', 'Staff']);
    expect(fitting('Martial Weapon')).not.toContain('Wand');
    expect(fitting('Martial Weapon')).toContain('Warstaff');
    expect(fitting('Martial Or Caster Weapon')).toContain('Staff');
    expect(fitting('Martial Or Caster Weapon')).not.toContain('Sceptre');
    expect(fitting('All')).toHaveLength(SLOTS.length);
    expect(fitting('Quarterstaff')).toEqual(['Warstaff']);
    expect(fitting('Maces or Talisman')).toEqual(['One Hand Mace', 'Two Hand Mace', 'Talisman']);
  });

  it('falls back to the listed class names for a new category', () => {
    expect(fitting('Some New Thing', ['Daggers', 'Claws'])).toEqual(['Claw', 'Dagger']);
    expect(fitting('Some New Thing')).toEqual([]);
    expect(effectFits({ category: 'Armour', classes: [] }, 'Ring')).toBe(false);
  });

  it('reads the slot from the class line of item text', () => {
    expect(slotFromItemClass('Quarterstaves')?.id).toBe('Warstaff');
    expect(slotFromItemClass('Body Armours')?.id).toBe('Body Armour');
    expect(slotFromItemClass('foci')?.id).toBe('Focus');
    expect(slotFromItemClass('Rings')).toBeUndefined();
  });

  it('starts body armour and two-handed weapons with two sockets', () => {
    expect(slotById('Body Armour')?.sockets).toBe(2);
    expect(slotById('Bow')?.sockets).toBe(2);
    expect(slotById('Helmet')?.sockets).toBe(1);
    expect(new Set(SLOTS.map((s) => s.id)).size).toBe(SLOTS.length);
  });
});
