import { describe, expect, it } from 'vitest';
import essencesFile from '../data/essences.json';
import report from '../data/report.json';
import weightsFile from '../data/weights.json';
import { applyAction, revealOptions } from '../src/apply';
import { BUNDLED_ESSENCES, BUNDLED_WEIGHTS, type WeightTable } from '../src/bundled';
import { classKeys } from '../src/data';
import { seededRng } from '../src/rng';
import { data, item, makeData, mod } from './fixtures';

const table = (classes: WeightTable['classes'], defaults: Record<string, number> = {}): WeightTable => ({
  source: 'test',
  generatedAt: '2026-01-01',
  defaults,
  classes,
});

describe('bundled weight table', () => {
  it('carries its source and date, and every community row mapped to a RePoE mod id when it was built', () => {
    expect(BUNDLED_WEIGHTS.source).toBe('poe2db.tw');
    expect(BUNDLED_WEIGHTS.generatedAt).toBe('2026-07-10');
    expect(weightsFile.unmapped).toEqual([]);
    expect(report.unmapped).toEqual([]);
    expect(report.ambiguous).toEqual([]);
    expect(report.essenceUnmapped).toEqual([]);
  });

  it('maps every ring mod of the fixture, which holds every ring affix, to a table weight', () => {
    const ring = data.base('Gold Ring')!;
    const pool = data.pool(ring, 'item');
    expect(pool.length).toBeGreaterThan(100);
    expect(pool.filter((m) => data.weightSource(m, ring) !== 'table').map((m) => m.id)).toEqual([]);
    const missing = new Set(data.weightReport().missing);
    expect(pool.some((m) => missing.has(m.id))).toBe(false);
  });

  it('reports table rows whose mod id the game data does not have', () => {
    const d = makeData({ weights: table({ Ring: { weights: { NoSuchMod1: 5 } } }, { IncreasedLife1: 7 }) });
    expect(d.weightReport()).toEqual({ rows: 2, missing: ['NoSuchMod1'] });
    // the fixture holds only ring, boots and a few other mods, so most bundled rows are reported here
    const full = data.weightReport();
    expect(full.rows).toBeGreaterThanOrEqual(Object.keys(BUNDLED_WEIGHTS.defaults).length);
    expect(full.missing).not.toContain('IncreasedLife1');
  });

  it('looks up the defence class first, then the class, then the default; a mod with no row keeps RePoE', () => {
    const boots = data.base('Iron Greaves')!;
    expect(classKeys(boots)).toEqual(['Boots|str_armour', 'Boots']);
    const d = makeData({
      weights: table(
        { 'Boots|str_armour': { weights: { IncreasedLife1: 300 }, none: ['IncreasedMana1'] }, Boots: {} },
        { IncreasedLife1: 1000, IncreasedMana1: 900, FireResist1: 800 },
      ),
    });
    const w = (id: string) => d.weight(d.mod(id)!, boots);
    expect(w('IncreasedLife1')).toBe(300);
    expect(w('FireResist1')).toBe(800);
    expect(w('IncreasedMana1')).toBe(1);
    expect(d.weightSource(d.mod('IncreasedMana1')!, boots)).toBe('repoe');
    // a mod the game data does not let roll on the base stays out
    expect(d.weight(d.mod('IncreasedLife1')!, data.base('Attuned Wand')!)).toBe(0);
  });

  it('leaves a class with no table on RePoE weights', () => {
    const wand = data.base('Attuned Wand')!;
    const d = makeData({ weights: table({ Ring: {} }, { IncreasedMana1: 900 }) });
    expect(d.weight(d.mod('IncreasedMana1')!, wand)).toBe(1);
  });
});

describe('bundled essences', () => {
  it('lists 82 essences from poe2db.tw; perfect and corrupted ones remove a mod', () => {
    expect(BUNDLED_ESSENCES.essences).toHaveLength(82);
    expect(essencesFile.generatedAt).toBe('2026-11-12');
    for (const e of BUNDLED_ESSENCES.essences) {
      if (e.name.startsWith('Perfect ')) expect(e.removes).toBe(true);
      if (/^(Lesser |Greater )?Essence of the (Body|Mind|Infinite)$/.test(e.name))
        expect(e.removes).toBe(false);
      expect(e.mods.length).toBeGreaterThan(0);
    }
  });

  it('applies an essence: a magic ring becomes rare with one of the three infinite mods', () => {
    const start = item('Iron Ring', 40, 'magic', [mod('IncreasedLife1')]);
    const seen = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      const r = applyAction(
        data,
        start,
        { action: 'essence', essence: 'Essence of the Infinite' },
        seededRng(seed),
      );
      if (!r.ok) throw new Error(r.reasons.join());
      expect(r.result.state.rarity).toBe('rare');
      seen.add(r.result.added[0]!);
    }
    expect([...seen].sort()).toEqual(['Dexterity4', 'Intelligence4', 'Strength4']);
  });
});

describe('reveal pools', () => {
  it('the first drawn option is always a desecrated mod when one can be offered', () => {
    const start = item('Gold Ring', 82, 'rare', [
      mod('IncreasedLife1'),
      {
        modId: null,
        affix: 'suffix',
        values: [],
        desecrated: true,
        hidden: { bone: 'preserved', minLevel: 0 },
      },
    ]);
    for (let seed = 1; seed <= 20; seed++) {
      const r = revealOptions(data, start, [], seededRng(seed));
      if (!r.ok) throw new Error(r.reasons.join());
      expect(r.options).toHaveLength(3);
      expect(data.mod(r.options[0]!)!.domain).toBe('desecrated');
    }
  });
});
