import { describe, expect, it } from 'vitest';
import raw from '../data/well-of-souls.json';
import { ITEM_CLASSES } from '../src/shared/manifest';
import {
  buildPool,
  classOfOffered,
  defenceOfOffered,
  existingGroups,
  matchChoices,
  revealCandidates,
  selectPools,
  spawnWeight,
  tagLabels,
  tierLabels,
  type RevealOptions,
} from '../src/shared/pool';
import { buildPoolView, buildView, readItem } from '../src/shared/scan';
import { DEFAULT_SETTINGS, type ScanRead } from '../src/shared/types';
import { realIndex } from './fixtures';

const ix = realIndex();
const robe: RevealOptions = {
  classes: ['Body Armours'],
  defence: 'int_armour',
  itemLevel: 82,
  bone: 'preserved',
  omen: 'none',
};
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

describe('trimmed data', () => {
  it('keeps every pool class the settings list, and every pool mod', () => {
    expect([...ITEM_CLASSES]).toEqual(ix.classes);
    expect(ix.mods).toHaveLength(raw.mods.length);
    for (const p of ix.pools) for (const m of p.mods) expect(ix.mods[m]).toBeDefined();
  });

  it('finds the pool of a base by id, with or without the metadata prefix', () => {
    const base = ix.pools.find((p) => p.itemClass === 'Rings')!.bases[0]!;
    expect(ix.poolsOfBase(base)[0]!.itemClass).toBe('Rings');
    expect(ix.poolsOfBase(`Metadata/Items/${base}`)[0]!.itemClass).toBe('Rings');
    expect(ix.poolsOfBase('Nope/Nothing')).toEqual([]);
  });
});

describe('pools', () => {
  it('picks the pool with the item defence and the fewest tags, else the generic one', () => {
    const armours = ix.pools.filter((p) => p.itemClass === 'Body Armours');
    expect(selectPools(armours, 'int_armour').map((p) => p.tags)).toEqual([
      ['int_armour', 'body_armour', 'armour', 'default'],
    ]);
    expect(selectPools(armours, '').map((p) => p.tags)).toEqual([['body_armour', 'armour', 'default']]);
    const rings = ix.pools.filter((p) => p.itemClass === 'Rings');
    expect(selectPools(rings, 'int_armour')).toEqual(rings);
  });

  it('uses the first spawn tag the pool has', () => {
    const mod = ix.mods.find((m) => m.weights.length > 1 && m.weights[0]![1] === 0)!;
    expect(spawnWeight(mod, [mod.weights[0]![0], 'default'])).toBe(0);
  });

  it('keeps one entry per mod with a positive weight', () => {
    const pool = buildPool(ix, robe);
    expect(new Set(pool.map((e) => e.mod.id)).size).toBe(pool.length);
    expect(pool.every((e) => e.weight > 0)).toBe(true);
  });

  it('numbers the tiers of a family from the highest mod level', () => {
    const pool = buildPool(ix, robe);
    const tiers = tierLabels(ix, pool, 'int_armour');
    const fire = pool
      .filter((e) => /\|Fire Resistance\]$/.test(e.mod.text) && e.mod.side === 'suffix')
      .sort((a, b) => b.mod.level - a.mod.level);
    expect(fire.length).toBeGreaterThan(3);
    expect(tiers.get(fire[0]!.mod.id.toLowerCase())).toEqual({ label: 'T1', count: fire.length });
    expect(tiers.get(fire[1]!.mod.id.toLowerCase())!.label).toBe('T2');
  });

  it('turns raw tags into readable tag names in a fixed order', () => {
    const mod = { ...ix.mods[0]!, tags: ['fire_resistance', 'unveiled_mod', 'attack'] };
    expect(tagLabels(mod, ['life'])).toEqual(['Attack', 'Fire', 'Life', 'Resistance']);
  });
});

describe('reveal candidates', () => {
  it('gives shares that add up to 100 within the ordinary pool and within the exclusive pool', () => {
    const c = revealCandidates(ix, robe);
    expect(c.blocked).toBeNull();
    const ordinary = c.list.filter((x) => !x.exclusive);
    const exclusive = c.list.filter((x) => x.exclusive);
    expect(sum(ordinary.map((x) => x.share))).toBeCloseTo(100, 6);
    expect(sum(exclusive.map((x) => x.share))).toBeCloseTo(100, 6);
    expect(sum(ordinary.map((x) => x.weight))).toBe(c.ordinaryTotal);
    expect(exclusive.every((x) => x.weight >= 1)).toBe(true);
    // weight 1000 out of the ordinary total
    const fire = ordinary.find((x) => x.text === '+(36-40)% to Fire Resistance')!;
    expect(fire.share).toBeCloseTo((100 * fire.weight) / c.ordinaryTotal, 9);
  });

  it('blocks a gnawed bone above item level 64 and caps it at 64 when the level is unknown', () => {
    expect(revealCandidates(ix, { ...robe, bone: 'gnawed' }).blocked).toMatch(/64 or lower/);
    const unknown = revealCandidates(ix, { ...robe, bone: 'gnawed', itemLevel: null });
    expect(Math.max(...unknown.list.map((x) => x.level))).toBeLessThanOrEqual(64);
    expect(
      Math.max(...revealCandidates(ix, { ...robe, itemLevel: null }).list.map((x) => x.level)),
    ).toBeGreaterThan(64);
  });

  it('offers only mods of level 40 or more with an ancient bone', () => {
    const list = revealCandidates(ix, { ...robe, bone: 'ancient' }).list;
    expect(list.length).toBeGreaterThan(0);
    expect(Math.min(...list.map((x) => x.level))).toBeGreaterThanOrEqual(40);
  });

  it('keeps only the omen family and ordinary mods with an omen', () => {
    const list = revealCandidates(ix, { ...robe, omen: 'kurgal' }).list;
    expect(new Set(list.map((x) => x.family))).toEqual(new Set(['none', 'kurgal']));
  });

  it('leaves out the groups the item already has', () => {
    const fire = buildPool(ix, robe).find(
      (e) => e.mod.text === '+(36-40)% to [Resistances|Fire Resistance]',
    )!;
    const list = revealCandidates(ix, { ...robe, existingGroups: fire.mod.groups }).list;
    expect(list.some((x) => x.id === fire.mod.id)).toBe(false);
  });
});

describe('choice matching', () => {
  const reads = [
    '+38% to Fire Resistance',
    '+56 to maximum Enerqy Shield',
    '+12 to Dexterity and lntelligence',
    '18% increased Rarity of Items found',
  ];

  it('matches OCR lines with misreads to the right mod with tier, weight and share', () => {
    const [fire, es, attr, rarity] = matchChoices(ix, reads, robe);
    expect(fire).toMatchObject({
      matched: true,
      text: '+(36-40)% to Fire Resistance',
      tier: 2,
      side: 'suffix',
    });
    expect(fire!.weight).toBeGreaterThan(0);
    expect(es).toMatchObject({ matched: true, text: '+(48-60) to maximum Energy Shield', side: 'prefix' });
    expect(attr).toMatchObject({ matched: true, exclusive: true, family: 'kurgal', tier: 1, tiers: 1 });
    expect(attr!.share).toBeCloseTo(
      100 / revealCandidates(ix, robe).list.filter((x) => x.exclusive).length,
      9,
    );
    // a body armour cannot roll rarity, so the line stays unmatched
    expect(rarity).toMatchObject({ matched: false, weight: null, tier: null });
  });

  it('names the mod from its words when the value is misread, using the tier nearest to it', () => {
    const [high, low] = matchChoices(ix, ['+430% to Fire Resistance', '+1% to Fire Resistance'], robe);
    expect(high).toMatchObject({ matched: true, tier: 1 });
    expect(high!.score).toBeLessThan(0.9);
    expect(low).toMatchObject({ matched: true });
    expect(low!.tier).toBe(low!.tiers);
  });

  it('shows tiers without weights when the item type is unknown', () => {
    const [fire] = matchChoices(ix, reads.slice(0, 1), { ...robe, classes: [] });
    expect(fire!.matched).toBe(true);
    expect(fire!.weight).toBeNull();
  });

  it('never leaves out an offered mod because a tooltip line looked like it', () => {
    const fire = buildPool(ix, robe).find(
      (e) => e.mod.text === '+(36-40)% to [Resistances|Fire Resistance]',
    )!;
    const [m] = matchChoices(ix, reads.slice(0, 1), { ...robe, existingGroups: fire.mod.groups });
    expect(m!.weight).not.toBeNull();
  });

  it('reads the mod groups of the item from its tooltip lines', () => {
    const groups = existingGroups(ix, 'Doom Weave\n+31% to Fire Resistance\nGarbage line 12', robe);
    const fire = buildPool(ix, robe).find(
      (e) => e.mod.text === '+(31-35)% to [Resistances|Fire Resistance]',
    )!;
    expect(groups).toEqual(fire.mod.groups);
  });
});

describe('scan views', () => {
  const robeBase = ix.pools.find((p) => p.itemClass === 'Body Armours' && p.tags[0] === 'int_armour')!
    .bases[0]!;
  const bases = [{ id: `Metadata/Items/${robeBase}`, name: "Expert Hexer's Robe" }];
  const text = 'Doom Weave\nExpert Hexer|s Robe\nItem Level: 82\nEnergy Shield: 312';
  const read = (over: Partial<ScanRead> = {}): ScanRead => ({
    at: 1,
    choices: ['+38% to Fire Resistance', '+56 to maximum Energy Shield', '+12 to Dexterity and Intelligence'],
    item: readItem(ix, text, bases),
    itemText: text,
    ...over,
  });

  it('reads the item from its base when the game data names it', () => {
    expect(read().item).toMatchObject({
      category: 'Body Armour',
      classes: ['Body Armours'],
      defence: 'int_armour',
      itemLevel: 82,
      baseName: "Expert Hexer's Robe",
    });
    // without base names, keywords and defence lines still give a result
    expect(readItem(ix, 'Item Class: Body Armours\nEnergy Shield: 3')).toMatchObject({
      classes: ['Body Armours'],
      defence: 'int_armour',
      baseId: null,
    });
  });

  it('builds a view with the bone part and no warning for a fully read item', () => {
    const v = buildView(ix, read(), DEFAULT_SETTINGS);
    expect(v).toMatchObject({
      status: 'ok',
      itemLabel: 'Body Armour',
      classSource: 'screen',
      bonePart: 'Rib',
    });
    expect(v.warning).toBeNull();
    expect(v.choices.filter((c) => c.matched)).toHaveLength(3);
  });

  it('warns about an unread item type, a gnawed bone on a high item and an unread item level', () => {
    // resistances fit many item types, so the mods do not name one
    const none = read({
      item: readItem(ix, 'nothing useful'),
      choices: ['+38% to Fire Resistance', '+31% to Cold Resistance', 'noise'],
    });
    expect(buildView(ix, none, DEFAULT_SETTINGS).warning).toMatch(/item type was not read/);
    expect(buildView(ix, read(), { ...DEFAULT_SETTINGS, bone: 'gnawed' }).warning).toMatch(/64 or lower/);
    const noLevel = read({ item: { ...read().item, itemLevel: null } });
    expect(buildView(ix, noLevel, DEFAULT_SETTINGS).warning).toMatch(/every tier/);
  });

  it('uses the item type setting over the screen read', () => {
    const v = buildView(ix, read(), { ...DEFAULT_SETTINGS, itemClass: 'Rings' });
    expect(v).toMatchObject({ itemLabel: 'Ring', classSource: 'setting', bonePart: 'Collarbone' });
  });

  it('falls back to a preserved cranium for an ancient bone on a jewel', () => {
    const jewel = read({ item: readItem(ix, 'Sapphire\nItem Level: 80') });
    const v = buildView(ix, jewel, { ...DEFAULT_SETTINGS, bone: 'ancient' });
    expect(v.warning).toMatch(/no ancient cranium/);
    const pool = buildPoolView(ix, jewel, { ...DEFAULT_SETTINGS, bone: 'ancient' });
    expect(Math.min(...pool.candidates.map((c) => c.level))).toBeLessThan(40);
  });

  // the three choices of a real reveal on an evasion body armour, read without the item tooltip
  const REAL = [
    '33% INCREASED EVASION RATING\n+33 TO MAXIMUM LIFE',
    '48 TO 76 PHYSICAL THORNS DAMAGE',
    '+52 TO SPIRIT',
  ];

  it('takes the item type and the defence from the revealed mods when the tooltip was not read', () => {
    const v = buildView(ix, read({ choices: REAL, item: readItem(ix, ''), itemText: '' }), DEFAULT_SETTINGS);
    expect(v).toMatchObject({ itemLabel: 'Body Armour', classSource: 'mods', defence: 'dex_armour' });
    expect(v.choices.map((c) => [c.text, c.tier, c.tiers])).toEqual([
      ['(33-38)% increased Evasion Rating, +(33-41) to maximum Life', 2, 6],
      ['(40-60) to (61-92) Physical Thorns damage', 3, 7],
      ['+(51-53) to Spirit', 3, 8],
    ]);
    expect(v.choices.every((c) => c.weight !== null)).toBe(true);
    expect(
      buildPoolView(ix, read({ choices: REAL, item: readItem(ix, ''), itemText: '' }), DEFAULT_SETTINGS)
        .itemLabel,
    ).toBe('Body Armour');
  });

  it('matches every defence variant when the item type is set but the defence is not known', () => {
    const v = buildView(ix, read({ choices: REAL, item: readItem(ix, ''), itemText: '' }), {
      ...DEFAULT_SETTINGS,
      itemClass: 'Body Armours',
    });
    expect(v.defence).toBe('dex_armour');
    expect(v.choices[0]!.text).toBe('(33-38)% increased Evasion Rating, +(33-41) to maximum Life');
    expect(v.choices[0]!.weight).not.toBeNull();
  });

  it('names no item type when the revealed mods fit more than one', () => {
    expect(classOfOffered(ix, ['+52 TO SPIRIT'])).toBeNull();
    expect(classOfOffered(ix, ['+38% to Fire Resistance', '+31% to Cold Resistance'])).toBeNull();
    expect(classOfOffered(ix, REAL)).toBe('Body Armours');
    expect(defenceOfOffered(ix, ['Body Armours'], [])).toBeNull();
  });

  it('lists the pool of the last item, or nothing when the item type is unknown', () => {
    const p = buildPoolView(ix, read(), DEFAULT_SETTINGS);
    expect(p.itemLabel).toBe('Body Armour');
    expect(p.candidates.length).toBeGreaterThan(50);
    expect(buildPoolView(ix, null, DEFAULT_SETTINGS).candidates).toEqual([]);
  });
});
