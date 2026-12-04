import { buildSnapshot } from '../src/shared/repoe';
import type { GameSnapshot } from '../src/shared/types';
import bases from './fixtures/base-items.json';
import passiveText from './fixtures/passive-stat-descriptions.json';
import statText from './fixtures/stat-descriptions.json';
import tree from './fixtures/tree.json';

export const files = () => ({ bases, tree, passiveText, statText });

/** The snapshot built from the cut RePoE fixtures. */
export const fixtureSnapshot = (version: string | null = '4.4.0.1', now = 1_000): GameSnapshot =>
  buildSnapshot(files(), version, now);

/** Emotion keys by short name, from the fixture snapshot. */
export function keysByShort(snap: GameSnapshot = fixtureSnapshot()): Record<string, string> {
  return Object.fromEntries(snap.emotions.map((e) => [e.short, e.key]));
}
