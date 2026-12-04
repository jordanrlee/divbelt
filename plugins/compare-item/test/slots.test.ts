import { parseItem, toKind } from '@divbelt/item-parser';
import { describe, expect, it } from 'vitest';
import { detectSlots } from '../src/shared/slots';
import { itemText } from './fixtures';

const slotsOf = (itemClass: string, worn: string[] = []) =>
  detectSlots(itemClass, toKind({ itemClass, rarity: 'rare', baseType: '' }), worn as never[]);

describe('slot detection', () => {
  it('maps every gear class the game copies to its slots', () => {
    const cases: Array<[string, string[]]> = [
      ['Helmets', ['helmet']],
      ['Body Armours', ['bodyArmour']],
      ['Gloves', ['gloves']],
      ['Boots', ['boots']],
      ['Amulets', ['amulet']],
      ['Belts', ['belt']],
      ['Rings', ['ring1', 'ring2']],
      ['Life Flasks', ['flask1']],
      ['Mana Flasks', ['flask2']],
      ['Charms', ['charm1', 'charm2', 'charm3']],
      ['Shields', ['weapon2']],
      ['Bucklers', ['weapon2']],
      ['Foci', ['weapon2']],
      ['Quivers', ['weapon2']],
      ['Claws', ['weapon1', 'weapon2']],
      ['Daggers', ['weapon1', 'weapon2']],
      ['One Hand Swords', ['weapon1', 'weapon2']],
      ['One Hand Axes', ['weapon1', 'weapon2']],
      ['One Hand Maces', ['weapon1', 'weapon2']],
      ['Spears', ['weapon1', 'weapon2']],
      ['Flails', ['weapon1', 'weapon2']],
      ['Sceptres', ['weapon1', 'weapon2']],
      ['Wands', ['weapon1']],
      ['Bows', ['weapon1']],
      ['Staves', ['weapon1']],
      ['Quarterstaves', ['weapon1']],
      ['Two Hand Swords', ['weapon1']],
      ['Two Hand Axes', ['weapon1']],
      ['Two Hand Maces', ['weapon1']],
      ['Crossbows', ['weapon1']],
      ['Talismans', ['weapon1']],
      ['Traps', ['weapon1']],
      ['Fishing Rods', ['weapon1']],
    ];
    for (const [cls, slots] of cases) expect(slotsOf(cls), cls).toEqual(slots);
  });

  it('reads older and hyphenated class spellings', () => {
    expect(slotsOf('Two-Handed Sword')).toEqual(['weapon1']);
    expect(slotsOf('One Handed Mace')).toEqual(['weapon1', 'weapon2']);
    expect(slotsOf('Helm')).toEqual(['helmet']);
    expect(slotsOf('Warstaff')).toEqual(['weapon1']);
  });

  it('returns no slot for items nobody wears', () => {
    for (const cls of [
      'Jewels',
      'Stackable Currency',
      'Waystones',
      'Skill Gems',
      'Support Gems',
      'Relics',
      'Tablet',
      'Socketable',
      'Omen',
      '',
    ])
      expect(slotsOf(cls), cls).toEqual([]);
  });

  it('adds the third ring and the swap set only where the worn set uses them', () => {
    expect(slotsOf('Rings', ['ring1', 'ring3'])).toEqual(['ring1', 'ring2', 'ring3']);
    expect(slotsOf('Wands', ['weapon1', 'weapon1Swap'])).toEqual(['weapon1', 'weapon1Swap']);
    expect(slotsOf('Daggers', ['weapon2Swap'])).toEqual(['weapon1', 'weapon2', 'weapon2Swap']);
    expect(slotsOf('Foci', ['weapon2Swap'])).toEqual(['weapon2', 'weapon2Swap']);
  });

  it('detects the slots of every gear fixture the parser reads', () => {
    const cases: Array<[string, string[]]> = [
      ['rare-body-armour', ['bodyArmour']],
      ['magic-ring', ['ring1', 'ring2']],
      ['rare-quarterstaff-runes', ['weapon1']],
      ['sceptre-spirit', ['weapon1', 'weapon2']],
      ['life-flask', ['flask1']],
      ['unique-charm', ['charm1', 'charm2', 'charm3']],
      ['enchant-corrupted', ['gloves']],
      ['unique-helmet-corrupted', ['helmet']],
      ['rare-crossbow', ['weapon1']],
      ['rare-wand-advanced', ['weapon1']],
      ['rare-jewel', []],
      ['currency-divine', []],
    ];
    for (const [name, slots] of cases) {
      const item = parseItem(itemText(name));
      expect(detectSlots(item.itemClass, item.kind), name).toEqual(slots);
    }
  });
});
