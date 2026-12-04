import { describe, expect, it } from 'vitest';
import { fromText, viewItem } from '../src/item';
import { parseModText, renderLines, templateKey } from '../src/text';
import { data, itemText } from './fixtures';

describe('mod text', () => {
  it('reads ranges and fixed numbers as slots and builds the parser template', () => {
    const [line] = parseModText('Adds (1-2) to 3 [Fire] damage to [Attack|Attacks]');
    expect(line).toEqual({
      text: 'Adds (1-2) to 3 Fire damage to Attacks',
      template: 'Adds # to # Fire damage to Attacks',
      slots: [
        { min: 1, max: 2, decimals: 0 },
        { min: 3, max: 3, decimals: 0 },
      ],
    });
  });

  it('keeps decimals, orders reversed ranges and splits hybrid lines', () => {
    expect(parseModText('(2.1-3) Life Regeneration per second')[0]!.slots).toEqual([
      { min: 2.1, max: 3, decimals: 1 },
    ]);
    expect(parseModText('Hits have (5-3)% reduced Critical Hit Chance against you')[0]!.slots).toEqual([
      { min: 3, max: 5, decimals: 0 },
    ]);
    expect(
      parseModText('5% increased [LightRadius|Light Radius]\n(8-12)% increased Mana Regeneration Rate'),
    ).toHaveLength(2);
  });

  it('renders rolled values in place of ranges', () => {
    const lines = parseModText('+(6-10)% to [Resistances|Fire Resistance]');
    expect(renderLines(lines, [8])).toEqual(['+8% to Fire Resistance']);
    expect(templateKey('+#% to Fire Resistance')).toBe(templateKey('#% to fire resistance'));
  });
});

describe('pasted items', () => {
  it('matches an advanced copy, hybrid lines included, by range and affix name', () => {
    const r = fromText(data, itemText('rare-ring-advanced'));
    expect(r.error).toBeNull();
    expect(r.name).toBe('Grim Coil');
    expect(r.unmatched).toEqual([]);
    expect(r.state).toMatchObject({ base: 'Iron Ring', itemLevel: 20, rarity: 'rare' });
    expect(r.state!.mods.map((m) => [m.modId, m.values])).toEqual([
      ['LightRadiusAndManaRegeneration1', [5, 10]],
      ['IncreasedLife2', [24]],
      ['AddedLightningDamage2', [1, 12]],
      ['FireResist2', [13]],
    ]);
  });

  it('reads fractured and desecrated markers and lists lines it cannot match', () => {
    const r = fromText(data, itemText('rare-ring-marked'));
    const byId = Object.fromEntries(r.state!.mods.map((m) => [m.modId, m]));
    expect(byId.ColdResist1).toMatchObject({ fractured: true, values: [7] });
    expect(byId.IncreasedLife3).toMatchObject({ values: [34] });
    expect(byId.Strength2).toBeDefined();
    expect(byId.AbyssModArmourJewelleryUlamanSuffixLightningChaosResistance).toMatchObject({
      desecrated: true,
    });
    expect(r.unmatched).toEqual(['Grants 3 Mana per Enemy Hit']);
  });

  it('finds the base inside a magic name', () => {
    const r = fromText(data, itemText('magic-ring'));
    expect(r.state).toMatchObject({ base: 'Iron Ring', rarity: 'magic', itemLevel: 14 });
    expect(r.state!.mods.map((m) => m.modId)).toEqual(['IncreasedLife2', 'Strength2']);
  });

  it('explains text that is not an item, and bases it does not know', () => {
    expect(fromText(data, 'hello').error).toBe('That is not item text.');
    const r = fromText(data, itemText('magic-ring').replace('Iron Ring', 'Moon Ring'));
    expect(r.error).toContain('is not a base');
  });
});

describe('item view', () => {
  it('shows prefixes first with tiers, rendered values and slot counts', () => {
    const r = fromText(data, itemText('rare-ring-advanced'));
    const v = viewItem(data, r.state!)!;
    expect(v.mods.map((m) => m.affix)).toEqual(['prefix', 'prefix', 'suffix', 'suffix']);
    const life = v.mods.find((m) => m.modId === 'IncreasedLife2')!;
    expect(life.lines).toEqual(['+24 to maximum Life']);
    expect(life.range).toBe('20-29');
    expect(life.tier).toBe(life.tierCount! - 1);
    expect(v.prefixes).toEqual({ used: 2, max: 3 });
    expect(v.suffixes).toEqual({ used: 2, max: 3 });
  });
});
