import { describe, expect, it } from 'vitest';
import { crop, stretchContrast, type Bgra } from '../src/shared/image';
import { parseRow } from '../src/shared/parser';
import {
  buildUnits,
  correctName,
  displayFor,
  distance,
  findPrice,
  formatAmount,
  lookupKey,
  priceRewards,
  type PriceItem,
  type PriceSource,
} from '../src/shared/pricing';

const item = (name: string, value: number, detailsId: string | null = null): PriceItem => ({
  name,
  value,
  detailsId,
  icon: `https://cdn/${name}.png`,
});

/** Values in divine orbs with 300 exalted and 30 chaos orbs per divine. */
const SOURCE: PriceSource = {
  rates: { exalted: 300, chaos: 30 },
  items: [
    item('Divine Orb', 1, 'divine-orb'),
    item('Exalted Orb', 1 / 300, 'exalted-orb'),
    item('Greater Exalted Orb', 0.05, 'greater-exalted-orb'),
    item('Perfect Exalted Orb', 0.4, 'perfect-exalted-orb'),
    item('Chaos Orb', 1 / 30, 'chaos-orb'),
    item('Orb of Alchemy', 0.002, 'orb-of-alchemy'),
    item('Regal Orb', 0.0025, 'regal-orb'),
    item('Mirror of Kalandra', 500, 'mirror-of-kalandra'),
    item('Masterwork Rune', 0.6),
  ],
};

const units = buildUnits(SOURCE);

describe('lookup', () => {
  it('builds lookup keys without counts, quotes, accents or dashes', () => {
    expect(lookupKey("3x Uhtred's  Omen")).toBe('uhtreds omen');
    expect(lookupKey('Hélix-Rune')).toBe('helix rune');
  });

  it('prefers an exact name, then an exact id, then the most valuable partial match', () => {
    expect(findPrice(SOURCE.items, 'exalted orb')?.name).toBe('Exalted Orb');
    expect(findPrice(SOURCE.items, 'perfect-exalted-orb')?.name).toBe('Perfect Exalted Orb');
    expect(findPrice(SOURCE.items, 'Masterwork')?.name).toBe('Masterwork Rune');
    expect(findPrice(SOURCE.items, 'Orb')).toBeUndefined();
    expect(findPrice(SOURCE.items, 'Skill: Fireball')).toBeUndefined();
  });

  it('snaps OCR names to the one close known name', () => {
    const known = SOURCE.items.map((i) => i.name);
    expect(correctName('Exa1ted Orb', known)).toBe('Exalted Orb');
    expect(correctName('GreaterExalted Orb', known)).toBe('Greater Exalted Orb');
    expect(correctName('Masterwerk Rune', known)).toBe('Masterwork Rune');
    expect(correctName('Orb', known)).toBe('Orb');
    expect(correctName('Something Else', known)).toBe('Something Else');
    expect(distance('kitten', 'sitting')).toBe(3);
    expect(distance('abc', 'abcdefgh', 2)).toBe(3);
  });
});

describe('display', () => {
  it('formats amounts like the game lists', () => {
    expect(formatAmount(3)).toBe('3');
    expect(formatAmount(2.9999)).toBe('3');
    expect(formatAmount(1.256)).toBe('1.26');
    expect(formatAmount(12.34)).toBe('12.3');
    expect(formatAmount(123.4)).toBe('123');
    expect(formatAmount(0.01234)).toBe('0.0123');
    expect(formatAmount(0)).toBe('0');
    expect(formatAmount(Number.NaN)).toBe('0');
  });

  it('knows the value of each unit', () => {
    expect(Object.fromEntries(units.map((u) => [u.key, u.divine]))).toMatchObject({
      divine: 1,
      chaos: 1 / 30,
      exalted: 1 / 300,
      mirror: 500,
      alchemy: 0.002,
      regal: 0.0025,
    });
  });

  it('shows the total in the most valuable unit that reaches one', () => {
    expect(displayFor('Masterwork Rune', 3, 1.8, units)).toEqual({ amount: '1.8', unit: 'divine' });
    expect(displayFor('Greater Exalted Orb', 3, 0.15, units)).toEqual({ amount: '4.5', unit: 'chaos' });
    expect(displayFor('X', 1, 0.01, units)).toEqual({ amount: '3', unit: 'exalted' });
    expect(displayFor('X', 1, 0.001, units)).toEqual({ amount: '0.3', unit: 'exalted' });
    expect(displayFor('X', 1, 1000, units)).toEqual({ amount: '2', unit: 'mirror' });
    expect(displayFor('X', 1, 1, [])).toBeNull();
  });

  it('shows a currency reward as its own count', () => {
    expect(displayFor('Regal Orb', 4, 0.01, units)).toEqual({ amount: '4', unit: 'regal' });
    expect(displayFor('Divine Orb', 2, 2, units)).toEqual({ amount: '2', unit: 'divine' });
  });
});

describe('priceRewards', () => {
  const parsed = [
    ...parseRow('3x Greater Exalted Orb').map((p) => ({ ...p, row: 0 })),
    ...parseRow('Unique Helmet').map((p) => ({ ...p, row: 1 })),
    ...parseRow('2x Divine Orb').map((p) => ({ ...p, row: 2 })),
    ...parseRow('Skill: Fireball').map((p) => ({ ...p, row: 3 })),
    ...parseRow('Masterwerk Rune').map((p) => ({ ...p, row: 4 })),
  ];

  it('prices, ranks and marks the best reward', () => {
    const known = SOURCE.items.map((i) => i.name);
    const out = priceRewards(parsed, SOURCE, known);
    expect(out.rewards.map((r) => [r.name, r.status, r.rank, r.best])).toEqual([
      ['Greater Exalted Orb', 'priced', 3, false],
      ['Unique Helmet', 'no-price', null, false],
      ['Divine Orb', 'priced', 1, true],
      ['Skill: Fireball', 'unknown', null, false],
      ['Masterwork Rune', 'priced', 2, false],
    ]);
    expect(out.rewards[0]).toMatchObject({ eachDivine: 0.05, display: { amount: '4.5', unit: 'chaos' } });
    expect(out.rewards[2]?.display).toEqual({ amount: '2', unit: 'divine' });
    expect(out.totalDivine).toBeCloseTo(0.15 + 2 + 0.6);
    expect(out.highValue).toBe(true);
  });

  it('keeps rewards without prices when the price list is missing', () => {
    const out = priceRewards(parsed, null, []);
    expect(out.rewards.every((r) => r.status !== 'priced' && !r.best)).toBe(true);
    expect(out.totalDivine).toBe(0);
    expect(out.highValue).toBe(false);
  });
});

describe('image preparation', () => {
  const img = (px: number[][]): Bgra => ({
    width: px.length,
    height: 1,
    scale: 1,
    bgra: Uint8Array.from(px.flat()),
  });

  it('crops a rectangle and clips it to the image', () => {
    const src: Bgra = { width: 3, height: 2, scale: 1.5, bgra: Uint8Array.from({ length: 24 }, (_, i) => i) };
    const c = crop(src, { x: 1, y: 1, width: 5, height: 5 });
    expect([c.width, c.height, c.scale]).toEqual([2, 1, 1.5]);
    expect([...c.bgra]).toEqual([16, 17, 18, 19, 20, 21, 22, 23]);
  });

  it('stretches gray values to full contrast', () => {
    const out = stretchContrast(
      img([
        [40, 40, 40, 255],
        [80, 80, 80, 255],
        [120, 120, 120, 255],
      ]),
    );
    expect([out.bgra[0], out.bgra[4], out.bgra[8], out.bgra[11]]).toEqual([0, 128, 255, 255]);
  });

  it('turns colored text gray and leaves a flat image as it is', () => {
    const colored = stretchContrast(img([[0, 0, 255, 255]]));
    expect(colored.bgra[0]).toBe(colored.bgra[2]);
    const flat = stretchContrast(
      img([
        [50, 50, 50, 255],
        [52, 52, 52, 255],
      ]),
    );
    expect([flat.bgra[0], flat.bgra[4]]).toEqual([50, 52]);
  });
});
