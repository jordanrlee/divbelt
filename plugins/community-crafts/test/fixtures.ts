import type { CraftFile } from '../src/shared/format';

export const NOW = '2026-12-01T10:00:00.000Z';

/** A valid craft with every field set. */
export const good = (): CraftFile => ({
  schemaVersion: 1,
  title: 'Ring',
  author: 'Me',
  gameVersion: '0.5',
  target: { base: 'Sapphire Ring', itemLevel: 75, mods: ['+# to maximum Life'] },
  materials: [{ name: 'Exalted Orb', count: 3 }],
  steps: [
    { action: 'Use an Exalted Orb', currency: 'Exalted Orb', result: 'Six mods', chance: 25, note: null },
  ],
  tags: ['ring'],
  rating: 4,
  created: NOW,
  updated: NOW,
});
