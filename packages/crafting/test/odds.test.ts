import { describe, expect, it } from 'vitest';
import { actionOdds } from '../src/odds';
import { data, item, makeData, mod, pOf } from './fixtures';

const close = (a: number, b: number) => expect(a).toBeCloseTo(b, 10);

/** The same fixture with RePoE weights only: every mod that can roll has weight 1. */
const repoe = makeData({ weights: null });

/**
 * Bundled ring weights of the ilvl 1 Iron Ring pool. Prefixes: added cold, fire and lightning 500 each, added
 * physical 1000, accuracy 800, evasion, life and mana 1000 each = 6300. Suffixes: all attributes 400, life and
 * mana on kill 750 each, the other nine 1000 each = 10900. Total 17200.
 */
const PREFIX_TOTAL = 6300;
const SUFFIX_TOTAL = 10900;
const TOTAL = PREFIX_TOTAL + SUFFIX_TOTAL;

/** The Iron Ring pool at item level 1 in RePoE 0.5.5.10. */
const RING_PREFIXES = [
  'AddedColdDamage1',
  'AddedFireDamage1',
  'AddedLightningDamage1',
  'AddedPhysicalDamage1',
  'IncreasedAccuracy1',
  'IncreasedEvasionRating1',
  'IncreasedLife1',
  'IncreasedMana1',
];
const RING_SUFFIXES = [
  'AllAttributes1',
  'CastSpeedJewellery1',
  'ColdResist1',
  'Dexterity1',
  'FireResist1',
  'Intelligence1',
  'LifeGainedFromEnemyDeath1',
  'LifeRegeneration1',
  'LightningResist1',
  'ManaGainedFromEnemyDeath1',
  'ManaRegeneration1',
  'Strength1',
];

describe('pool and single adds', () => {
  it('the ilvl 1 Iron Ring pool is 8 prefixes (6300) and 12 suffixes (10900) with bundled weights', () => {
    const base = data.base('Iron Ring')!;
    const pool = data.pool(base, 'item').filter((m) => m.level <= 1);
    const side = (a: string) => pool.filter((m) => m.affix === a);
    const sum = (list: typeof pool) => list.reduce((a, m) => a + data.weight(m, base), 0);
    expect(
      side('prefix')
        .map((m) => m.id)
        .sort(),
    ).toEqual(RING_PREFIXES);
    expect(
      side('suffix')
        .map((m) => m.id)
        .sort(),
    ).toEqual(RING_SUFFIXES);
    expect(sum(side('prefix'))).toBe(PREFIX_TOTAL);
    expect(sum(side('suffix'))).toBe(SUFFIX_TOTAL);
    expect(data.weightSource(data.mod('IncreasedLife1')!, base)).toBe('table');
    // RePoE alone gives each of them weight 1
    expect(repoe.pool(base, 'item').every((m) => repoe.weight(m, base) === 1)).toBe(true);
    // item level 5 adds ItemFoundRarityIncrease1 (level 3) and LifeRegeneration2 (level 5)
    expect(data.pool(base, 'item').filter((m) => m.level <= 5)).toHaveLength(22);
  });

  it('transmutation on a normal ring at ilvl 1: life 1000/17200, prefix 6300/17200, an estimate', () => {
    const o = actionOdds(data, item('Iron Ring', 1, 'normal'), { action: 'transmute' });
    expect(o.allowed).toBe(true);
    expect(o.adds).toHaveLength(20);
    close(pOf(o.adds, 'IncreasedLife1'), 1000 / TOTAL);
    close(pOf(o.adds, 'AllAttributes1'), 400 / TOTAL);
    close(o.sides.prefix, PREFIX_TOTAL / TOTAL);
    close(o.sides.suffix, SUFFIX_TOTAL / TOTAL);
    expect(o.estimate).toBe(true);
    expect(o.notes).toContain('Spawn weights are community estimates from poe2db.tw (2026-07-10).');
  });

  it('with RePoE weights only each of the 20 mods is 1/20 and the odds are game data', () => {
    const o = actionOdds(repoe, item('Iron Ring', 1, 'normal'), { action: 'transmute' });
    close(pOf(o.adds, 'IncreasedLife1'), 1 / 20);
    close(o.sides.prefix, 8 / 20);
    expect(o.estimate).toBe(false);
  });

  it('item level gate: at ilvl 5 the total is 17200 + 2000, so the life regen family is 2000/19200', () => {
    const o = actionOdds(data, item('Iron Ring', 5, 'normal'), { action: 'transmute' });
    expect(o.adds).toHaveLength(22);
    close(pOf(o.adds, 'LifeRegeneration1') + pOf(o.adds, 'LifeRegeneration2'), 2000 / 19200);
    expect(pOf(o.adds, 'IncreasedLife2')).toBe(0);
  });

  it('augmentation on a magic ring with a prefix: only suffixes, strength 1000/10900', () => {
    const o = actionOdds(data, item('Iron Ring', 1, 'magic', [mod('IncreasedLife1')]), { action: 'augment' });
    close(o.sides.suffix, 1);
    close(pOf(o.adds, 'Strength1'), 1000 / SUFFIX_TOTAL);
    expect(pOf(o.adds, 'IncreasedMana1')).toBe(0);
  });

  it('regal at ilvl 5 skips taken groups: 19200 - 1000 (life) - 1000 (fire) = 17200, strength 1000/17200', () => {
    const o = actionOdds(data, item('Iron Ring', 5, 'magic', [mod('IncreasedLife1'), mod('FireResist1')]), {
      action: 'regal',
    });
    expect(o.adds).toHaveLength(20);
    close(pOf(o.adds, 'Strength1'), 1000 / 17200);
    expect(pOf(o.adds, 'IncreasedLife1')).toBe(0);
    expect(pOf(o.adds, 'FireResist1')).toBe(0);
  });

  it('a full side is skipped: 3 prefixes and strength leave suffixes 10900 - 1000, dexterity 1000/9900', () => {
    const rare = item('Iron Ring', 1, 'rare', [
      mod('IncreasedLife1'),
      mod('IncreasedMana1'),
      mod('IncreasedAccuracy1'),
      mod('Strength1'),
    ]);
    const o = actionOdds(data, rare, { action: 'exalt' });
    close(o.sides.suffix, 1);
    close(pOf(o.adds, 'Dexterity1'), 1000 / 9900);
  });

  it('a spawn weight override wins over the table: 3000 / (17200 - 1000 + 3000) = 3000/19200', () => {
    const d = makeData({ overrides: { Strength1: { weight: 3000, source: 'community' } } });
    const o = actionOdds(d, item('Iron Ring', 1, 'normal'), { action: 'transmute' });
    close(pOf(o.adds, 'Strength1'), 3000 / 19200);
    close(pOf(o.adds, 'Dexterity1'), 1000 / 19200);
    expect(d.weightSource(d.mod('Strength1')!, d.base('Iron Ring')!)).toBe('override');
    expect(o.estimate).toBe(true);
  });
});

describe('omens on adds', () => {
  const rare = () => item('Iron Ring', 1, 'rare', [mod('IncreasedLife1'), mod('FireResist1')]);

  it('sinistral exaltation: open prefixes 6300 - 1000 (life) = 5300, mana 1000/5300', () => {
    const o = actionOdds(data, rare(), { action: 'exalt', omens: ['sinistral-exaltation'] });
    close(o.sides.prefix, 1);
    close(pOf(o.adds, 'IncreasedMana1'), 1000 / 5300);
  });

  it('greater exaltation with RePoE weights: 1/18 + (17/18)(1/17) = 1/9 for each of 18 open mods', () => {
    const o = actionOdds(repoe, rare(), { action: 'exalt', omens: ['greater-exaltation'] });
    close(pOf(o.adds, 'Strength1'), 1 / 9);
    close(o.sides.prefix + o.sides.suffix, 2);
  });

  it('greater exaltation with table weights: strength first, or second after any other mod x', () => {
    const base = data.base('Iron Ring')!;
    const open = data
      .pool(base, 'item')
      .filter((m) => m.level <= 1 && !['IncreasedLife1', 'FireResist1'].includes(m.id));
    const total = open.reduce((a, m) => a + data.weight(m, base), 0);
    expect(total).toBe(TOTAL - 2000);
    // 1000/T + sum over x of w(x)/T * 1000/(T - w(x))
    let want = 1000 / total;
    for (const m of open) {
      const w = data.weight(m, base);
      if (m.id !== 'Strength1') want += (w / total) * (1000 / (total - w));
    }
    const o = actionOdds(data, rare(), { action: 'exalt', omens: ['greater-exaltation'] });
    close(pOf(o.adds, 'Strength1'), want);
    close(o.sides.prefix + o.sides.suffix, 2);
  });

  it('greater exaltation needs two free slots', () => {
    const full = item('Iron Ring', 1, 'rare', [
      mod('IncreasedLife1'),
      mod('IncreasedMana1'),
      mod('IncreasedAccuracy1'),
      mod('Strength1'),
      mod('Dexterity1'),
    ]);
    const o = actionOdds(data, full, { action: 'exalt', omens: ['greater-exaltation'] });
    expect(o.allowed).toBe(false);
    expect(o.reasons).toEqual(['The item needs 2 free slots.']);
  });

  it('sinistral alchemy with RePoE weights: 3 prefixes of 8 give 1 - C(7,3)/C(8,3) = 3/8 each, 1/12 per suffix', () => {
    const o = actionOdds(repoe, item('Iron Ring', 1, 'normal'), {
      action: 'alchemy',
      omens: ['sinistral-alchemy'],
    });
    close(pOf(o.adds, 'IncreasedLife1'), 3 / 8);
    close(pOf(o.adds, 'Strength1'), 1 / 12);
    close(o.sides.prefix, 3);
    close(o.sides.suffix, 1);
  });

  it('sinistral alchemy with table weights: its one suffix is strength with 1000/10900', () => {
    const o = actionOdds(data, item('Iron Ring', 1, 'normal'), {
      action: 'alchemy',
      omens: ['sinistral-alchemy'],
    });
    close(pOf(o.adds, 'Strength1'), 1000 / SUFFIX_TOTAL);
    close(o.sides.prefix, 3);
    close(o.sides.suffix, 1);
  });

  it('alchemy without omens adds four mods in total', () => {
    const o = actionOdds(data, item('Iron Ring', 1, 'normal'), { action: 'alchemy' });
    close(o.sides.prefix + o.sides.suffix, 4);
    close(
      o.adds.reduce((a, c) => a + c.p, 0),
      4,
    );
  });

  it('alchemy on an ilvl 82 ring stays exact and quick over the full pool', () => {
    const t0 = performance.now();
    const o = actionOdds(data, item('Gold Ring', 82, 'normal'), { action: 'alchemy' }, [
      { family: data.mod('IncreasedLife1')!.family, minLevel: 1 },
    ]);
    expect(performance.now() - t0).toBeLessThan(3000);
    close(
      o.adds.reduce((a, c) => a + c.p, 0),
      4,
    );
    expect(o.target!.complete).toBeGreaterThan(0);
  });

  it('two side omens of one kind are refused', () => {
    const o = actionOdds(data, rare(), {
      action: 'exalt',
      omens: ['sinistral-exaltation', 'dextral-exaltation'],
    });
    expect(o.reasons).toEqual(['Use only one omen of each kind.']);
  });

  it('an omen for another orb is refused', () => {
    const o = actionOdds(data, rare(), { action: 'exalt', omens: ['whittling'] });
    expect(o.reasons[0]).toContain('does not change Exalted Orb');
  });
});

describe('removals', () => {
  const three = () =>
    item('Iron Ring', 1, 'rare', [mod('IncreasedLife1'), mod('IncreasedMana1'), mod('FireResist1')]);

  it('chaos: remove 1/3 each, then 17200 - 2000 open; life comes back only after its own removal: 1/3 x 1000/15200', () => {
    const o = actionOdds(data, three(), { action: 'chaos' });
    expect(o.removes.map((r) => r.p)).toEqual([1 / 3, 1 / 3, 1 / 3]);
    close(pOf(o.adds, 'IncreasedLife1'), (1 / 3) * (1000 / 15200));
    close(pOf(o.adds, 'Strength1'), 3 * (1 / 3) * (1000 / 15200));
  });

  it('whittling removes the lowest mod level: life 2 (level 6) stays, the two level 1 mods are 1/2 each', () => {
    const rare = item('Iron Ring', 10, 'rare', [
      mod('IncreasedLife2'),
      mod('IncreasedMana1'),
      mod('FireResist1'),
    ]);
    const o = actionOdds(data, rare, { action: 'chaos', omens: ['whittling'] });
    expect(o.removes).toEqual([
      { index: 1, p: 0.5 },
      { index: 2, p: 0.5 },
    ]);
  });

  it('erasure removes only one side: the suffix is removed for sure', () => {
    const o = actionOdds(data, three(), { action: 'chaos', omens: ['dextral-erasure'] });
    expect(o.removes).toEqual([{ index: 2, p: 1 }]);
  });

  it('greater annulment removes two of three: C(3,2) = 3 pairs, each mod gone in 2 of 3', () => {
    const o = actionOdds(data, three(), { action: 'annul', omens: ['greater-annulment'] });
    for (const r of o.removes) close(r.p, 2 / 3);
    expect(o.estimate).toBe(true);
  });

  it('fractured mods are never removed: annul picks among the other two, 1/2 each', () => {
    const rare = item('Iron Ring', 1, 'rare', [
      mod('IncreasedLife1', { fractured: true }),
      mod('IncreasedMana1'),
      mod('FireResist1'),
    ]);
    const o = actionOdds(data, rare, { action: 'annul' });
    expect(o.removes).toEqual([
      { index: 1, p: 0.5 },
      { index: 2, p: 0.5 },
    ]);
  });

  it('omen of light removes only the desecrated mod', () => {
    const rare = item('Iron Ring', 1, 'rare', [
      mod('IncreasedLife1'),
      mod('FireResist1', { desecrated: true }),
    ]);
    const o = actionOdds(data, rare, { action: 'annul', omens: ['light'] });
    expect(o.removes).toEqual([{ index: 1, p: 1 }]);
  });
});

describe('fracturing', () => {
  it('needs four mods; a desecrated mod counts but is not picked: 3 candidates, 1/3 each', () => {
    const rare = item('Iron Ring', 1, 'rare', [
      mod('IncreasedLife1'),
      mod('IncreasedMana1'),
      mod('FireResist1'),
      mod('Strength1', { desecrated: true }),
    ]);
    const o = actionOdds(data, rare, { action: 'fracture' });
    expect(o.allowed).toBe(true);
    expect(o.fractures).toEqual([
      { index: 0, p: 1 / 3 },
      { index: 1, p: 1 / 3 },
      { index: 2, p: 1 / 3 },
    ]);
  });

  it('is refused with three mods or with a fractured mod', () => {
    const three = item('Iron Ring', 1, 'rare', [
      mod('IncreasedLife1'),
      mod('IncreasedMana1'),
      mod('FireResist1'),
    ]);
    expect(actionOdds(data, three, { action: 'fracture' }).reasons).toEqual([
      'Fracturing Orb needs an item with at least 4 mods.',
    ]);
    const done = item('Iron Ring', 1, 'rare', [
      mod('IncreasedLife1', { fractured: true }),
      mod('IncreasedMana1'),
      mod('FireResist1'),
      mod('Strength1'),
    ]);
    expect(actionOdds(data, done, { action: 'fracture' }).reasons).toEqual([
      'The item already has a fractured mod.',
    ]);
  });
});

describe('requirements', () => {
  it('a corrupted item cannot be changed', () => {
    const it = { ...item('Iron Ring', 1, 'rare', [mod('IncreasedLife1')]), corrupted: true };
    expect(actionOdds(data, it, { action: 'exalt' }).reasons).toEqual([
      'The item is corrupted and cannot be changed.',
    ]);
  });

  it('rarity rules: regal needs magic, exalt needs rare', () => {
    expect(actionOdds(data, item('Iron Ring', 1, 'normal'), { action: 'regal' }).reasons).toEqual([
      'Regal Orb needs a magic item.',
    ]);
    expect(actionOdds(data, item('Iron Ring', 1, 'magic'), { action: 'exalt' }).reasons).toEqual([
      'Exalted Orb needs a rare item.',
    ]);
  });

  it('a perfect exalted orb on an ilvl 1 ring falls back to each best tier: the same 1000/16200 as a plain exalt', () => {
    const o = actionOdds(data, item('Iron Ring', 1, 'rare', [mod('IncreasedLife1')]), {
      action: 'exalt-perfect',
    });
    expect(o.adds).toHaveLength(19);
    close(pOf(o.adds, 'Strength1'), 1000 / (TOTAL - 1000));
  });

  it('a greater exalted orb at ilvl 20 drops tiers below level 35 where a family has a better one', () => {
    const o = actionOdds(data, item('Iron Ring', 20, 'rare', [mod('FireResist1')]), {
      action: 'exalt-greater',
    });
    const plain = actionOdds(data, item('Iron Ring', 20, 'rare', [mod('FireResist1')]), { action: 'exalt' });
    // with every tier of every family below level 35 at ilvl 20, each family keeps only its best tier
    expect(pOf(o.adds, 'IncreasedLife1')).toBe(0);
    expect(pOf(o.adds, 'IncreasedLife2')).toBe(0);
    expect(pOf(o.adds, 'IncreasedLife3')).toBeGreaterThan(0);
    expect(o.adds.length).toBeLessThan(plain.adds.length);
    close(
      o.adds.reduce((a, c) => a + c.p, 0),
      1,
    );
  });

  it('perfect transmutation (mod level 70): each added mod is level 70+ or the best tier of its family', () => {
    const base = data.base('Gold Ring')!;
    const o = actionOdds(data, item('Gold Ring', 82, 'normal'), { action: 'transmute-perfect' });
    const best = (id: string) => data.family(base, data.mod(id)!.family).find((m) => m.level <= 82)!.id;
    expect(o.adds.length).toBeGreaterThan(0);
    expect(o.adds.every((c) => data.mod(c.modId)!.level >= 70 || best(c.modId) === c.modId)).toBe(true);
    expect(pOf(o.adds, 'IncreasedLife1')).toBe(0);
  });

  it('divine needs a value that can change', () => {
    const fixed = item('Iron Ring', 1, 'rare', [mod('IncreasedLife1', { fractured: true })]);
    expect(actionOdds(data, fixed, { action: 'divine' }).reasons).toEqual([
      'No mod on the item has a value that can change.',
    ]);
    expect(
      actionOdds(data, item('Iron Ring', 1, 'rare', [mod('IncreasedLife1')]), { action: 'divine' }).rerolls,
    ).toBe(true);
  });
});

describe('essences', () => {
  it('come from the bundled table per item class, with game data spawn tags picking the fitting mod', () => {
    const ring = data.base('Iron Ring')!;
    const boots = data.base('Iron Greaves')!;
    const ids = (base: typeof ring, name: string) => data.essence(name, base)?.mods.map((m) => m.id);
    expect(ids(ring, 'Lesser Essence of the Body')).toEqual(['IncreasedLife2']);
    expect(ids(ring, 'Essence of the Infinite')).toEqual(['Dexterity4', 'Intelligence4', 'Strength4']);
    // strength armour boots roll only strength
    expect(ids(boots, 'Essence of the Infinite')).toEqual(['Strength4']);
    expect(ids(boots, 'Lesser Essence of Enhancement')).toEqual([
      'LocalIncreasedPhysicalDamageReductionRatingPercent2',
    ]);
    expect(data.essence('Lesser Essence of Enhancement', ring)).toBeUndefined();
    expect(data.essence('Essence of Hysteria', ring)).toMatchObject({ removes: true });
  });

  it('upgrade a magic item to rare with the essence mod for sure', () => {
    const o = actionOdds(data, item('Iron Ring', 20, 'magic', [mod('IncreasedLife1')]), {
      action: 'essence',
      essence: 'Lesser Essence of Insulation',
    });
    expect(o.adds).toEqual([{ modId: 'FireResist2', p: 1 }]);
    close(o.sides.suffix, 1);
  });

  it('an essence with three mods gives each that fits with 1/3', () => {
    const o = actionOdds(data, item('Iron Ring', 40, 'magic', [mod('IncreasedLife1')]), {
      action: 'essence',
      essence: 'Essence of the Infinite',
    });
    for (const id of ['Dexterity4', 'Intelligence4', 'Strength4']) close(pOf(o.adds, id), 1 / 3);
    expect(o.estimate).toBe(true);
  });

  it('a taken group leaves the other mods: strength taken gives dexterity or intelligence, 1/2 each', () => {
    const o = actionOdds(data, item('Iron Ring', 40, 'magic', [mod('Strength1')]), {
      action: 'essence',
      essence: 'Essence of the Infinite',
    });
    close(pOf(o.adds, 'Dexterity4'), 1 / 2);
    close(pOf(o.adds, 'Intelligence4'), 1 / 2);
  });

  it('refuse a taken essence mod group, a wrong class, a wrong kind or no essence', () => {
    const magic = item('Iron Ring', 20, 'magic', [mod('FireResist1')]);
    const reasons = (essence?: string) =>
      actionOdds(data, magic, { action: 'essence', ...(essence ? { essence } : {}) }).reasons;
    expect(reasons('Lesser Essence of Insulation')).toEqual([
      'The item has no free slot or free mod group for the essence mod.',
    ]);
    expect(reasons('Lesser Essence of Enhancement')).toEqual([
      'Lesser Essence of Enhancement does not apply to this item class.',
    ]);
    expect(reasons('Essence of Hysteria')).toEqual([
      'Essence of Hysteria is used on a rare item and removes a mod.',
    ]);
    expect(reasons()).toEqual(['Pick the essence.']);
  });

  it('a removing essence takes one of three (1/3 each) and adds its mod', () => {
    const o = actionOdds(
      data,
      item('Iron Ring', 60, 'rare', [mod('IncreasedLife1'), mod('IncreasedMana1'), mod('FireResist1')]),
      { action: 'essence-perfect', essence: 'Essence of Hysteria' },
    );
    expect(o.removes.map((r) => r.p)).toEqual([1 / 3, 1 / 3, 1 / 3]);
    expect(pOf(o.adds, 'ManaRegeneration5')).toBe(1);
  });

  it('with a full suffix side the removal takes only suffixes: 1/3 each of the three', () => {
    const o = actionOdds(
      data,
      item('Iron Ring', 60, 'rare', [
        mod('IncreasedLife1'),
        mod('FireResist1'),
        mod('ColdResist1'),
        mod('Strength1'),
      ]),
      { action: 'essence-perfect', essence: 'Essence of Hysteria' },
    );
    expect(o.removes).toEqual([
      { index: 1, p: 1 / 3 },
      { index: 2, p: 1 / 3 },
      { index: 3, p: 1 / 3 },
    ]);
  });
});

describe('targets', () => {
  const rare = () => item('Iron Ring', 1, 'rare', [mod('IncreasedLife1'), mod('FireResist1')]);
  const strength = { family: data.mod('Strength1')!.family, minLevel: 1 };

  it('exalt hits a strength target with 1000 / (17200 - 2000)', () => {
    const o = actionOdds(data, rare(), { action: 'exalt' }, [strength]);
    close(o.target!.progress, 1000 / 15200);
    close(o.target!.complete, 1000 / 15200);
  });

  it('a target the item already has is complete before and after an exalt, with no progress', () => {
    const life = { family: data.mod('IncreasedLife1')!.family, minLevel: 1 };
    const o = actionOdds(data, rare(), { action: 'exalt' }, [life]);
    close(o.target!.complete, 1);
    close(o.target!.progress, 0);
  });

  it('a tier floor counts that tier and better: at ilvl 10 only IncreasedLife2 meets it, 1000/27700', () => {
    const normal = item('Iron Ring', 10, 'normal');
    const life2 = { family: data.mod('IncreasedLife1')!.family, minLevel: data.mod('IncreasedLife2')!.level };
    const o = actionOdds(data, normal, { action: 'transmute' }, [life2]);
    // the ilvl 10 pool has 34 mods: prefixes 13800 and suffixes 13900; only IncreasedLife2 (level 6) meets it
    close(o.target!.progress, 1000 / 27700);
  });
});
