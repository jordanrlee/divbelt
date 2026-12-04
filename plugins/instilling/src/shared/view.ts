import type { Emotion, RecipeView } from './types';

type Named = Pick<Emotion, 'key' | 'short' | 'name'>;

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** The short name of an emotion key, or a neutral word when the key is unknown. */
export const shortOf = (key: string, emotions: readonly Named[]): string =>
  emotions.find((e) => e.key === key)?.short ?? 'Unknown emotion';

/** One plain sentence for what a recipe needs. */
export function statusText(
  r: Pick<RecipeView, 'status' | 'missing' | 'upgrades'>,
  emotions: readonly Named[],
): string {
  if (r.status === 'ready') return 'Ready';
  if (r.status === 'upgrade') return `Ready after ${plural(r.upgrades, 'bench upgrade')}`;
  return `Missing ${r.missing.map((m) => `${m.count} ${shortOf(m.key, emotions)}`).join(', ')}`;
}

export const statusTone = (r: Pick<RecipeView, 'status'>): 'good' | 'warn' | 'dim' =>
  r.status === 'ready' ? 'good' : r.status === 'upgrade' ? 'warn' : 'dim';

/** Recipes whose notable, stat text or emotions contain every word of the query. */
export function filterRecipes(
  recipes: readonly RecipeView[],
  query: string,
  emotions: readonly Named[],
  readyOnly: boolean,
): RecipeView[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return recipes.filter((r) => {
    if (readyOnly && r.status === 'missing') return false;
    if (!words.length) return true;
    const names = r.emotions.flatMap((k) => {
      const e = emotions.find((x) => x.key === k);
      return e ? [e.name] : [];
    });
    const hay = [r.name, ...r.lines, ...names].join('\n').toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}
