import type { Craft, SortKey } from './types';

export interface LibraryQuery {
  search: string;
  /** A tag to keep, or "" for every tag. */
  tag: string;
  sort: SortKey;
}

const haystack = (c: Craft): string =>
  [c.title, c.author, c.target.base, ...c.tags, ...c.target.mods].join('\n').toLowerCase();

/** Crafts that contain every search word and the tag, in the chosen order. */
export function queryLibrary(crafts: readonly Craft[], q: LibraryQuery): Craft[] {
  const words = q.search.toLowerCase().split(/\s+/).filter(Boolean);
  const kept = crafts.filter(
    (c) => (!q.tag || c.tags.includes(q.tag)) && words.every((w) => haystack(c).includes(w)),
  );
  const byTitle = (a: Craft, b: Craft) => a.title.localeCompare(b.title) || a.id - b.id;
  const order: Record<SortKey, (a: Craft, b: Craft) => number> = {
    updated: (a, b) => b.updated.localeCompare(a.updated) || byTitle(a, b),
    title: byTitle,
    rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || byTitle(a, b),
    steps: (a, b) => a.steps.length - b.steps.length || byTitle(a, b),
  };
  return kept.sort(order[q.sort]);
}

/** Every tag in the library, sorted. */
export function allTags(crafts: readonly Craft[]): string[] {
  return [...new Set(crafts.flatMap((c) => c.tags))].sort();
}

/** Splits "a, b c" tag input into clean lower-case tags without repeats. */
export function parseTags(text: string): string[] {
  const out: string[] = [];
  for (const t of text.split(',')) {
    const tag = t.trim().toLowerCase();
    if (tag && !out.includes(tag)) out.push(tag);
  }
  return out;
}
