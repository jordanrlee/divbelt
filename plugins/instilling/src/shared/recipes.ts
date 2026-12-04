import { OWNED_MAX, type Emotion, type Notable, type Owned, type Recipe } from './types';

export const RECIPE_SIZE = 3;

/** Sorts emotion keys by family and rank, so the same three emotions always read the same. */
export function sortKeys(keys: readonly string[], emotions: readonly Emotion[]): string[] {
  const pos = new Map(emotions.map((e, i) => [e.key, i]));
  return [...keys].sort((a, b) => (pos.get(a) ?? 1e9) - (pos.get(b) ?? 1e9) || a.localeCompare(b));
}

/** A key for a set of three emotions that ignores their order. */
export const comboKey = (keys: readonly string[]): string => [...keys].sort().join('+');

export interface RecipeDraft {
  id?: string | null;
  notable: number;
  emotions: string[];
}

export type SaveResult = { ok: true; recipe: Recipe } | { ok: false; problem: string };

/** Checks a recipe the user entered against the game data and the other recipes. */
export function checkRecipe(
  draft: unknown,
  recipes: readonly Recipe[],
  notables: ReadonlyMap<number, Notable>,
  emotions: readonly Emotion[],
  newId: () => string,
): SaveResult {
  const d = draft as Partial<RecipeDraft> | null;
  if (!d || typeof d !== 'object') return { ok: false, problem: 'The recipe is not valid.' };
  const notable = typeof d.notable === 'number' ? notables.get(d.notable) : undefined;
  if (!notable) return { ok: false, problem: 'Pick a notable.' };
  const known = new Set(emotions.map((e) => e.key));
  const keys = Array.isArray(d.emotions) ? d.emotions.filter((k): k is string => typeof k === 'string') : [];
  if (keys.length !== RECIPE_SIZE || !keys.every((k) => known.has(k)))
    return { ok: false, problem: 'Pick three emotions.' };
  const id = typeof d.id === 'string' && recipes.some((r) => r.id === d.id) ? d.id : null;
  const others = recipes.filter((r) => r.id !== id);
  const same = others.find((r) => r.notable === notable.hash);
  if (same) return { ok: false, problem: `${notable.name} already has a recipe.` };
  const combo = comboKey(keys);
  const clash = others.find((r) => comboKey(r.emotions) === combo);
  if (clash) return { ok: false, problem: `These emotions already give ${clash.name}.` };
  return {
    ok: true,
    recipe: {
      id: id ?? newId(),
      notable: notable.hash,
      name: notable.name,
      emotions: sortKeys(keys, emotions),
    },
  };
}

/** Keeps only well-formed stored recipes. */
export function cleanRecipes(raw: unknown): Recipe[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(
    (r): r is Recipe =>
      !!r &&
      typeof r === 'object' &&
      typeof (r as Recipe).id === 'string' &&
      typeof (r as Recipe).notable === 'number' &&
      typeof (r as Recipe).name === 'string' &&
      Array.isArray((r as Recipe).emotions) &&
      (r as Recipe).emotions.length === RECIPE_SIZE &&
      (r as Recipe).emotions.every((k) => typeof k === 'string'),
  );
}

/** A whole count between zero and the cap; anything else reads as zero. */
export const cleanCount = (n: unknown): number =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(OWNED_MAX, Math.max(0, Math.floor(n))) : 0;

/** Keeps only positive whole counts. */
export function cleanOwned(raw: unknown): Owned {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Owned = {};
  for (const [k, v] of Object.entries(raw)) {
    const n = cleanCount(v);
    if (n > 0) out[k] = n;
  }
  return out;
}
