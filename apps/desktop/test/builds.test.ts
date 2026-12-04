import { describe, expect, it } from 'vitest';
import type { BuildSnapshot } from '@divbelt/build';
import { createEventBus, type GameEvents } from '@divbelt/core';
import { kvStore, openDb } from '@divbelt/storage';
import { buildLabel, createBuilds } from '../src/main/builds';

const build = (over: Partial<BuildSnapshot> = {}): BuildSnapshot => ({
  source: 'pob',
  origin: 'Pasted code',
  character: '',
  className: 'Witch',
  ascendancy: 'Blood Mage',
  level: 95,
  stats: { Life: 1930 },
  equipment: {},
  tree: null,
  skills: [],
  notes: '',
  importedAt: 1,
  ...over,
});

describe('active build', () => {
  it('keeps the build across restarts and announces each change', () => {
    const db = openDb(':memory:');
    const bus = createEventBus<GameEvents>();
    const seen: Array<GameEvents['build:changed']> = [];
    bus.on('build:changed', (e) => seen.push(e));
    const a = createBuilds(kvStore(db, 'builds'), bus, () => 7);
    expect(a.active()).toBeNull();
    a.setActive(build());
    expect(createBuilds(kvStore(db, 'builds'), bus).active()?.stats.Life).toBe(1930);
    a.setActive(null);
    expect(createBuilds(kvStore(db, 'builds'), bus).active()).toBeNull();
    expect(seen).toEqual([
      { at: 7, label: 'Blood Mage, level 95' },
      { at: 7, label: null },
    ]);
  });

  it('ignores a stored value that is not a build', () => {
    const db = openDb(':memory:');
    kvStore(db, 'builds').set('active', 'junk');
    expect(createBuilds(kvStore(db, 'builds'), createEventBus<GameEvents>()).active()).toBeNull();
  });

  it('names a build by character, class and level', () => {
    expect(buildLabel(build({ character: 'Testchar' }))).toBe('Testchar, Blood Mage, level 95');
    expect(buildLabel(build({ ascendancy: '', className: '' }))).toBe('Build, level 95');
  });
});
