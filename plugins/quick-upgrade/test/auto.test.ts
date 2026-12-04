import { describe, expect, it } from 'vitest';
import { parseItem } from '@divbelt/item-parser';
import { autoPick, buildPick, itemPick, mainSkill } from '../src/main/auto';
import { defaultProfiles } from '../src/shared/profiles';
import { builds, itemText } from './helpers';

describe('auto pick from the active build', () => {
  it.each([
    ['maxroll-4s7us0qb', 'caster', 'Frost Bomb is a spell'],
    ['maxroll-c75wj0yu', 'caster', 'Frost Wall is a spell'],
    ['maxroll-ix9r0wd9', 'physical_attack', 'Ancestral Spirits is a physical attack'],
    ['maxroll-m2mv805p', 'elemental_attack', 'Lightning Arrow is an elemental attack'],
    ['maxroll-x66mok0h', 'speed_crit', 'Quarterstaff Strike crits 100% of the time'],
    ['maxroll-z04il07a', 'dot_ailment', 'Most of your damage is damage over time'],
  ])('%s picks %s', (name, id, reason) => {
    expect(buildPick(builds[name]!)).toEqual({ id, reason });
  });

  it('takes the skill group with the most supports as the main skill', () => {
    expect(mainSkill(builds['maxroll-m2mv805p']!)?.gems[0]?.name).toBe('Lightning Arrow');
  });

  it('falls back to the item when no build is active, then to balanced', () => {
    const profiles = defaultProfiles();
    const wand = parseItem(itemText('rare-wand-advanced'));
    expect(itemPick(wand, 'weapon.wand', profiles)?.id).toBe('caster');
    expect(autoPick(null, wand, 'weapon.wand', profiles)?.profile.id).toBe('caster');
    const armour = parseItem(itemText('rare-body-armour'));
    expect(autoPick(null, armour, 'armour.chest', profiles)?.profile.id).toBe('defence_tank');
    expect(autoPick(null, armour, 'armour.chest', [])).toBeNull();
  });

  it('uses the build pick only while that profile exists', () => {
    const profiles = defaultProfiles().filter((p) => p.id !== 'caster');
    const wand = parseItem(itemText('rare-wand-advanced'));
    const pick = autoPick(builds['maxroll-4s7us0qb']!, wand, 'weapon.wand', profiles);
    expect(pick?.profile.id).not.toBe('caster');
    expect(pick?.reason).toBe('Picked from the item type and its mods');
  });
});
