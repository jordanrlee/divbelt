import type { PassiveTree } from '@divbelt/tree';
import type { Emotion } from './types';

/** A main tree notable as the finder searches it. */
export interface FinderNotable {
  hash: number;
  name: string;
  lines: string[];
  /** Emotion item names without spaces, as the tree export lists them; null when no recipe instils it. */
  recipe: string[] | null;
}

/** Main tree notables from GGG's tree, with their stat lines and instil recipes, by name. */
export function finderNotables(tree: PassiveTree): FinderNotable[] {
  const out: FinderNotable[] = [];
  for (const n of tree.nodes.values()) {
    const name = n.name.trim();
    if (n.kind !== 'notable' || n.ascendancy || !name) continue;
    out.push({ hash: n.id, name, lines: n.stats, recipe: n.recipe?.length ? n.recipe : null });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name) || a.hash - b.hash);
}

const squash = (s: string) => s.replace(/\s+/g, '').toLowerCase();

/** The emotion a recipe token names, such as "DilutedLiquidIre"; undefined when the game data lacks it. */
export const emotionFor = (token: string, emotions: readonly Emotion[]): Emotion | undefined =>
  emotions.find((e) => squash(e.name) === squash(token));

/** "ConcentratedLiquidIsolation" gives "Concentrated Liquid Isolation". */
export const spaced = (token: string): string => token.replace(/([a-z])([A-Z])/g, '$1 $2');

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();
/** A plural word also matches its singular, so "strikes" finds "Strike Skills". */
const stem = (w: string) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w);

/** How well a notable matches a query; 0 when it does not. */
export function matchScore(n: Pick<FinderNotable, 'name' | 'lines'>, query: string): number {
  const q = norm(query);
  if (!q) return 0;
  const words = q.split(' ');
  const name = norm(n.name);
  const text = n.lines.map(norm).join('\n');
  if (name === q) return 100;
  if (name.startsWith(q)) return 90;
  if (name.includes(q)) return 80;
  if (words.every((w) => name.includes(stem(w)))) return 70;
  if (text.includes(q)) return 60;
  const all = `${name}\n${text}`;
  if (!words.every((w) => all.includes(stem(w)))) return 0;
  // more words matched as typed rank higher than ones matched through their singular
  return 20 + Math.min(30, words.filter((w) => all.includes(w)).length * 5);
}

/** Notables that match a query, best first; instillable ones lead among equal matches. */
export function searchNotables(
  notables: readonly FinderNotable[],
  query: string,
  limit = 50,
): FinderNotable[] {
  const hits: Array<{ n: FinderNotable; score: number }> = [];
  for (const n of notables) {
    const score = matchScore(n, query);
    if (score > 0) hits.push({ n, score });
  }
  return hits
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(!!b.n.recipe) - Number(!!a.n.recipe) ||
        a.n.name.localeCompare(b.n.name) ||
        a.n.hash - b.n.hash,
    )
    .slice(0, limit)
    .map((h) => h.n);
}
