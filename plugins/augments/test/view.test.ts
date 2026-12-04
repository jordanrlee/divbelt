import { describe, expect, it } from 'vitest';
import type { AugmentView } from '../src/shared/types';
import {
  familyCounts,
  filterAugments,
  levelText,
  statOptions,
  statValue,
  type ListFilter,
} from '../src/shared/view';
import { viewsFor } from './helpers';

const armour = viewsFor('Body Armour');
const base: ListFilter = { query: '', family: 'all', stat: '', showBonded: true, sort: 'level' };
const names = (list: AugmentView[]) => list.map((a) => a.name);
const priced = armour.map((a) => ({
  ...a,
  price:
    a.name === 'Desert Rune'
      ? { amount: '2', unit: 'exalted' as const, value: 0.02 }
      : a.name === 'Greater Desert Rune'
        ? { amount: '1', unit: 'divine' as const, value: 1 }
        : null,
}));

describe('statOptions', () => {
  it('lists each stat once with how many augments grant it', () => {
    const opts = statOptions(armour, false);
    const fire = opts.find((o) => o.shape === '#% to fire resistance')!;
    expect(fire).toEqual({ shape: '#% to fire resistance', label: '+#% to Fire Resistance', count: 2 });
    expect(opts.map((o) => o.label)).toEqual(
      [...opts.map((o) => o.label)].sort((a, b) => a.localeCompare(b)),
    );
    expect(opts.some((o) => o.shape === '# to maximum life')).toBe(false);
    expect(statOptions(armour, true).find((o) => o.shape === '# to maximum life')!.count).toBeGreaterThan(1);
  });
});

describe('filterAugments', () => {
  it('filters by family tab and by name, kind or effect text', () => {
    expect(names(filterAugments(armour, { ...base, family: 'soul-core' }))).toEqual([
      'Soul Core of Jiquani',
      'Soul Core of Tacati',
    ]);
    expect(names(filterAugments(armour, { ...base, query: 'storm' }))).toEqual([
      'Lesser Storm Rune',
      'Storm Rune',
    ]);
    expect(names(filterAugments(armour, { ...base, query: 'chaos resistance' }))).toEqual([
      'Soul Core of Tacati',
    ]);
    expect(filterAugments(armour, { ...base, query: 'maximum mana', showBonded: false })).toEqual([]);
    expect(filterAugments(armour, { ...base, query: 'maximum mana' }).length).toBeGreaterThan(0);
  });

  it('puts the biggest value of a picked stat first', () => {
    const list = filterAugments(armour, { ...base, stat: '#% to fire resistance', showBonded: false });
    expect(names(list)).toEqual(['Greater Desert Rune', 'Desert Rune']);
    expect(statValue(list[0]!, '#% to fire resistance', true)).toBe(18);
    const all = filterAugments(armour, { ...base, stat: '#% to fire resistance' });
    expect(names(all)).toEqual(['Legacy of Ashrend', 'Greater Desert Rune', 'Desert Rune']);
    expect(statValue(list[0]!, 'nothing', true)).toBeNull();
  });

  it('sorts by level, name or price with unknown prices last', () => {
    const byLevel = filterAugments(armour, base).map((a) => a.level ?? 0);
    expect(byLevel).toEqual([...byLevel].sort((a, b) => a - b));
    const byName = names(filterAugments(armour, { ...base, sort: 'name' }));
    expect(byName).toEqual([...byName].sort((a, b) => a.localeCompare(b)));
    expect(names(filterAugments(priced, { ...base, sort: 'price' })).slice(0, 2)).toEqual([
      'Desert Rune',
      'Greater Desert Rune',
    ]);
  });
});

describe('labels', () => {
  it('counts each family and writes the level', () => {
    const c = familyCounts(armour);
    expect(c.all).toBe(armour.length);
    expect(c.rune + c['soul-core'] + c.idol + c.other).toBe(c.all);
    expect(levelText({ level: 30 })).toBe('Level 30');
    expect(levelText({ level: null })).toBe('');
  });
});
