import { describe, expect, it } from 'vitest';
import { kvStore, openDb } from '@divbelt/storage';
import { ProfileStore } from '../src/main/profiles-store';
import {
  choices,
  cleanProfile,
  cleanWeight,
  defaultProfiles,
  statCatalog,
  uniqueName,
} from '../src/shared/profiles';

const fresh = () => {
  let t = 1000;
  return new ProfileStore(kvStore(openDb(':memory:'), 'quick-upgrade'), () => t++);
};

describe('default profiles', () => {
  it('ships the ten profiles with readable names and positive weights', () => {
    const list = defaultProfiles();
    expect(list.map((p) => p.id)).toEqual([
      'balanced',
      'caster',
      'physical_attack',
      'elemental_attack',
      'dot_ailment',
      'minion_spirit',
      'defence_tank',
      'speed_crit',
      'rarity_balanced',
      'rarity',
    ]);
    expect(list.map((p) => p.name)).toContain('Damage over time and ailments');
    for (const p of list) {
      expect(p.builtin).toBe(true);
      expect(p.stats.length).toBeGreaterThan(10);
      for (const s of p.stats) {
        expect(s.weight).toBeGreaterThan(0);
        expect(s.label).not.toMatch(/stat_/);
        for (const id of s.ids) expect(id).toMatch(/^(explicit|implicit)\.stat_\d+$/);
      }
    }
  });

  it('keeps the shipped weights, such as life and spell levels on caster', () => {
    const caster = defaultProfiles().find((p) => p.id === 'caster')!;
    expect(caster.stats.find((s) => s.label === '+# to maximum Life')?.weight).toBe(0.25);
    expect(caster.stats.find((s) => s.label === '+# to Level of all Spell Skills')).toMatchObject({
      weight: 70,
      slots: ['weapon.wand', 'weapon.staff', 'weapon.runedagger', 'armour.focus', 'accessory.amulet'],
    });
  });

  it('lists every known stat once for adding, and the picker choices around the profiles', () => {
    const cat = statCatalog();
    expect(new Set(cat.map((c) => c.ids[0])).size).toBe(cat.length);
    expect(cat.length).toBeGreaterThan(100);
    const c = choices(defaultProfiles());
    expect(c[0]!.id).toBe('auto');
    expect(c.at(-1)!.id).toBe('build');
    expect(c).toHaveLength(12);
  });
});

describe('profile store', () => {
  it('reads the defaults until something changes', () => {
    expect(fresh().list()).toEqual(defaultProfiles());
  });

  it('renames and changes weights, and keeps the id and icon', () => {
    const s = fresh();
    const caster = s.list().find((p) => p.id === 'caster')!;
    const edited = {
      ...caster,
      id: 'caster',
      icon: 'custom' as const,
      name: '  My caster  ',
      stats: caster.stats.map((x, i) => (i === 0 ? { ...x, weight: 12.34567 } : x)).slice(0, 3),
    };
    const after = s.save(edited).find((p) => p.id === 'caster')!;
    expect(after.name).toBe('My caster');
    expect(after.icon).toBe('caster');
    expect(after.stats).toHaveLength(3);
    expect(after.stats[0]!.weight).toBe(12.346);
    expect(s.list().find((p) => p.id === 'caster')!.name).toBe('My caster');
  });

  it('adds, duplicates and removes profiles', () => {
    const s = fresh();
    const added = s.add();
    expect(added.profiles.at(-1)).toMatchObject({
      id: added.id,
      name: 'New profile',
      builtin: false,
      stats: [],
    });
    const dup = s.duplicate('caster');
    const copy = dup.profiles.find((p) => p.id === dup.id)!;
    expect(copy).toMatchObject({ name: 'Caster copy', builtin: false, icon: 'caster' });
    expect(copy.stats).toEqual(dup.profiles.find((p) => p.id === 'caster')!.stats);
    expect(dup.profiles.indexOf(copy)).toBe(2);
    expect(s.duplicate('caster').profiles.some((p) => p.name === 'Caster copy 2')).toBe(true);
    expect(s.remove('caster').some((p) => p.id === 'caster')).toBe(false);
    expect(s.duplicate('missing').id).toBeNull();
  });

  it('resets one shipped profile, and restores all shipped profiles while keeping custom ones', () => {
    const s = fresh();
    const balanced = s.list()[0]!;
    s.save({ ...balanced, name: 'Changed', stats: [] });
    expect(s.reset('balanced')[0]).toEqual(defaultProfiles()[0]);
    const own = s.add().id;
    s.remove('caster');
    s.save({ ...s.list()[0]!, stats: [] });
    const all = s.resetAll();
    expect(all.slice(0, 10)).toEqual(defaultProfiles());
    expect(all.at(-1)!.id).toBe(own);
    expect(s.reset(own)).toEqual(all);
  });

  it('repairs broken stored profiles', () => {
    const p = cleanProfile({
      id: 'x',
      name: '',
      stats: [
        { ids: ['explicit.stat_1', 'bad id'], label: '', weight: -3 },
        { ids: ['explicit.stat_1'], label: 'dup', weight: 1 },
        { ids: [], label: 'none', weight: 1 },
      ],
    });
    expect(p).toMatchObject({ name: 'Untitled profile', icon: 'custom', builtin: false });
    expect(p.stats).toEqual([{ ids: ['explicit.stat_1'], label: 'explicit.stat_1', weight: 0 }]);
    expect(cleanWeight(Number.NaN)).toBe(0);
    expect(cleanWeight(5000)).toBe(1000);
    expect(uniqueName('Caster', defaultProfiles())).toBe('Caster 2');
  });
});
