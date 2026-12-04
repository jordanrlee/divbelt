import { describe, expect, it } from 'vitest';
import { applyHandlers, render, StatTexts, stripMarkup, type StatDescription } from '../src/shared/stat-text';
import passiveText from './fixtures/passive-stat-descriptions.json';
import statText from './fixtures/stat-descriptions.json';

const desc = (
  ids: string[],
  variants: Array<Partial<StatDescription['English'][number]>>,
  hidden = false,
) => ({
  ids,
  hidden,
  English: variants.map((v) => ({
    condition: [{}],
    format: ['#'],
    index_handlers: [[]],
    string: '{0}',
    ...v,
  })),
});

describe('applyHandlers', () => {
  it('scales values and rounds as the handler says', () => {
    expect(applyHandlers(1000, ['divide_by_one_hundred'])).toBe(10);
    expect(applyHandlers(90, ['per_minute_to_per_second'])).toBe(1.5);
    expect(applyHandlers(1500, ['milliseconds_to_seconds_2dp'])).toBe('1.50');
    expect(applyHandlers(1500, ['milliseconds_to_seconds_2dp_if_required'])).toBe(1.5);
    expect(applyHandlers(25, ['negate'])).toBe(-25);
    expect(applyHandlers(7, ['canonical_stat'])).toBe(7);
    expect(applyHandlers(10, ['divide_by_three'])).toBe(3.33);
  });
});

describe('render', () => {
  it('picks the variant whose conditions fit and signs "+#" values', () => {
    const d = desc(
      ['x'],
      [
        { condition: [{ min: 1 }], format: ['+#'], string: '{0} to [Strength]' },
        {
          condition: [{ max: -1 }],
          format: ['#'],
          index_handlers: [['negate']],
          string: '{0}% reduced [Mana|Mana Cost]',
        },
      ],
    );
    expect(render(d, [5])).toEqual(['+5 to Strength']);
    expect(render(d, [-8])).toEqual(['8% reduced Mana Cost']);
    expect(render(d, [0])).toBeNull();
  });

  it('honours negated conditions and splits lines', () => {
    const d = desc(
      ['x'],
      [{ condition: [{ min: 1, max: 1, negated: true }], string: 'Line {0}\nSecond line' }],
    );
    expect(render(d, [2])).toEqual(['Line 2', 'Second line']);
    expect(render(d, [1])).toBeNull();
  });

  it('strips game markup', () => {
    expect(stripMarkup('Gain [Onslaught] and [Charges|Charges] on [Stun|Heavy Stun]')).toBe(
      'Gain Onslaught and Charges on Heavy Stun',
    );
  });
});

describe('StatTexts', () => {
  it('uses the first file that names a stat and keeps description order', () => {
    const texts = new StatTexts([
      [desc(['b'], [{ string: 'Passive wording {0}' }])],
      [desc(['a'], [{ string: 'First {0}' }]), desc(['b'], [{ string: 'Item wording {0}' }])],
    ]);
    expect(texts.lines({ a: 1, b: 2 })).toEqual(['Passive wording 2', 'First 1']);
  });

  it('fills multi-stat descriptions once and skips hidden or unknown stats', () => {
    const texts = new StatTexts([
      [
        desc(
          ['min', 'max'],
          [
            {
              condition: [{}, {}],
              format: ['#', '#'],
              index_handlers: [[], []],
              string: 'Adds {0} to {1} Fire Damage',
            },
          ],
        ),
        desc(['secret'], [{}], true),
      ],
    ]);
    expect(texts.lines({ min: 3, max: 7, secret: 1, unknown: 4 })).toEqual(['Adds 3 to 7 Fire Damage']);
  });

  it('renders real RePoE wording with a value handler', () => {
    const texts = new StatTexts([
      passiveText as unknown as StatDescription[],
      statText as unknown as StatDescription[],
    ]);
    const [line] = texts.lines({ base_body_armour_permyriad_to_gain_as_physical_thorns_damage: 1000 });
    expect(line).toBe('Gain Physical Thorns damage equal to 10% of Item Armour on Equipped Body Armour');
  });
});
