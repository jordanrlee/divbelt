import { describe, expect, it } from 'vitest';
import {
  bonePart,
  categoryClasses,
  className,
  detectCategory,
  detectDefence,
  detectItemLevel,
  editDistance,
  findBase,
} from '../src/shared/item';
import { rowText, startsWithValue } from '../src/shared/scan';
import {
  choiceLine,
  displayText,
  familyKey,
  fixWordDigits,
  numbers,
  pickBestText,
  tierNumber,
  usefulLines,
  valuesFit,
  withNumericPrefix,
} from '../src/shared/text';

describe('OCR line parsing', () => {
  it('keeps mod lines and drops buttons, the title and short noise', () => {
    expect(usefulLines('THE WELL OF SOULS\n|  +38% to Fire Resistance -\r\nCONFIRM\nx1\n')).toEqual([
      '+38% to Fire Resistance',
    ]);
  });

  it('joins a wrapped choice into one mod line and fixes digits inside words', () => {
    expect(choiceLine('38% increased Spirit Reservation Efficiency\nof Ski11s')).toBe(
      '38% increased Spirit Reservation Efficiency of Skills',
    );
    expect(choiceLine('Choose one\n+38% to Fire Resistance')).toBe('+38% to Fire Resistance');
    expect(choiceLine('no mod here')).toBe('');
    expect(fixWordDigits('+56 to maximum Enerqy Shie1d')).toBe('+56 to maximum Enerqy Shield');
    expect(fixWordDigits('of Ski11s')).toBe('of Skills');
    expect(fixWordDigits('+10% to Cold Res1stance')).toBe('+10% to Cold Reslstance');
    expect(fixWordDigits('+101 to Life')).toBe('+101 to Life');
  });

  it('prefers the read that looks most like a whole mod', () => {
    expect(pickBestText('lncreased Fire', '+38% to Fire Resistance')).toBe('+38% to Fire Resistance');
    expect(pickBestText('', '  ')).toBe('');
    // the sharp read of a hybrid lost its second line; the soft read kept it
    const soft = '33% INCREASED EVASION RATING\n+33 TO MAXIMUM LIFE';
    expect(pickBestText('33% INCREASEb EVASION RATING\n+33', soft)).toBe(soft);
    // a misread symbol costs a read its tie
    expect(pickBestText('48 TO 76 PHY$ICAL THORNS DAMAGE', '48 TO 76 PHYSICAL THORNS DAMAGE')).toBe(
      '48 TO 76 PHYSICAL THORNS DAMAGE',
    );
  });

  it('puts back a leading value that only the close read of the left part kept', () => {
    expect(withNumericPrefix('% to Fire Resistance', '+38 %')).toBe('+38% % to Fire Resistance');
    expect(withNumericPrefix('to maximum Life', '+ 101')).toBe('+101 to maximum Life');
    expect(withNumericPrefix('+38% to Fire Resistance', '+12')).toBe('+38% to Fire Resistance');
    expect(withNumericPrefix('to maximum Life', 'abc')).toBe('to maximum Life');
  });

  it('builds a row from its reads and decides when the left part needs a read', () => {
    expect(startsWithValue(' +38% to')).toBe(true);
    expect(startsWithValue('to maximum Life')).toBe(false);
    expect(rowText({ sharp: 'to maximum Life', soft: 'tomaximum', prefix: '+101' })).toBe(
      '+101 to maximum Life',
    );
  });

  it('reads numbers without signs, with a comma as decimal point', () => {
    expect(numbers('+12 to -3 and 4,5%')).toEqual([12, 3, 4.5]);
  });

  it('checks that every read value fits its own stat range', () => {
    expect(valuesFit([38], [[36, 40]], '+(36-40)% to Fire Resistance')).toBe(true);
    expect(valuesFit([41], [[36, 40]], '+(36-40)% to Fire Resistance')).toBe(false);
    // two values cannot share one range
    expect(valuesFit([3, 3.5], [[2, 4]], '(2-4)% increased Damage')).toBe(false);
    expect(
      valuesFit(
        [3, 7],
        [
          [2, 4],
          [6, 9],
        ],
        'Adds (2-4) to (6-9) Fire Damage',
      ),
    ).toBe(true);
    // a value the template prints is not a rolled value
    expect(valuesFit([3, 100], [[2, 4]], '(2-4) Fire Thorns damage per 100 maximum Life')).toBe(true);
  });

  it('gives tiers of one mod the same family key and shows mod text plainly', () => {
    expect(familyKey('+(36-40)% to [Fire] Resistance')).toBe(familyKey('+(41-45)% to [Fire] Resistance'));
    expect(
      familyKey('(41-59)% increased Damage against Enemies with [ArmourBreak|Fully Broken Armour]'),
    ).toBe('#% increased damage against enemies with fully broken armour');
    expect(displayText('(110-154)% increased [Physical] Damage\n15% reduced [Attack] Speed')).toBe(
      '(110-154)% increased Physical Damage, 15% reduced Attack Speed',
    );
    expect(tierNumber('T3')).toBe(3);
    expect(tierNumber('?')).toBe(Infinity);
  });
});

describe('item header parsing', () => {
  const header = "Doom Weave\nExpert Hexer's Robe\nltem Level: 82\nEnergy Shield: 312\nEvasion Rating: 120";

  it('reads the item level, the defences and a category word', () => {
    expect(detectItemLevel(header)).toBe(82);
    expect(detectItemLevel('Iterm Level 7')).toBeNull();
    expect(detectItemLevel('Itern Level 7')).toBe(7);
    expect(detectDefence(header)).toBe('dex_int_armour');
    expect(detectDefence('Armour: 20\nEvasion: 3\nEnergy Shield: 9')).toBe('str_dex_int_armour');
    expect(detectDefence('no defences')).toBe('');
    expect(detectCategory('Item Class: Body Armours\nRobe')).toBe('Body Armour');
    expect(detectCategory('Item Class: Two Hand Maces')).toBe('Two Handed Mace');
    expect(detectCategory('Time-Lost Ruby\nItem Level: 80')).toBe('Time-Lost Ruby');
    expect(detectCategory('Sapphire\n+8% to Cold Resistance')).toBe('Sapphire Jewel');
    expect(detectCategory('Gold Ring')).toBe('Ring');
    expect(detectCategory('')).toBeNull();
    expect(detectCategory('nothing here')).toBeNull();
  });

  it('maps categories to pool classes and bone parts', () => {
    expect(categoryClasses('Body Armour')).toEqual(['Body Armours']);
    expect(categoryClasses('Mace')).toEqual(['One Hand Maces', 'Two Hand Maces']);
    expect(categoryClasses(null)).toEqual([]);
    expect(bonePart('Rings')).toBe('Collarbone');
    expect(bonePart('Bucklers')).toBe('Rib');
    expect(bonePart('Foci')).toBe('Rib');
    expect(bonePart('Time-Lost Ruby Jewels')).toBe('Cranium');
    expect(bonePart('Quivers')).toBe('Jawbone');
    expect(bonePart(null)).toBeNull();
    expect(className('Body Armours')).toBe('Body Armour');
    expect(className('Foci')).toBe('Focus');
    expect(className('Gloves')).toBe('Gloves');
    expect(className('Ruby Jewels')).toBe('Ruby Jewel');
  });

  it('finds the base an OCR line names, even with a misread letter', () => {
    const bases = [
      { id: 'Metadata/Items/Armours/BodyArmours/FourBodyInt8', name: "Expert Hexer's Robe" },
      { id: 'Metadata/Items/Rings/FourRing1', name: 'Iron Ring' },
    ];
    expect(findBase(header.split('\n'), bases)?.name).toBe("Expert Hexer's Robe");
    expect(findBase(['Expert Hexer|s Robe'], bases)?.name).toBe("Expert Hexer's Robe");
    expect(findBase(['Glowing Iron Ring of the Fox'], bases)?.name).toBe('Iron Ring');
    expect(findBase(['Expert Hexers Rabe'], bases)?.name).toBe("Expert Hexer's Robe");
    expect(findBase(['Something else'], bases)).toBeNull();
    expect(editDistance('kitten', 'sitting', 3)).toBe(3);
    expect(editDistance('kitten', 'sitting', 1)).toBe(2);
  });
});
