/** The longest search text this tool aims for; the game search box refuses longer text. */
export const SEARCH_LIMIT = 250;

/** One quoted search term: it matches when any part matches, or when none does if negated. */
export interface Term {
  parts: string[];
  not?: boolean;
}

export type MatchMode = 'any' | 'all';

/** Trims each part, drops quotes and blanks, and removes repeats ignoring case. */
export function cleanParts(parts: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of parts) {
    const p = raw
      .trim()
      .replace(/^"+|"+$/g, '')
      .trim();
    if (!p || seen.has(p.toLowerCase())) continue;
    seen.add(p.toLowerCase());
    out.push(p);
  }
  return out;
}

/** Escapes regex characters so the text matches literally. */
export const escapeLiteral = (text: string): string => text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');

/** Renders one term as the search box reads it, such as "a|b" or "!a|b" in quotes. */
export function renderTerm(term: Term): string {
  const parts = cleanParts(term.parts);
  if (!parts.length) return '';
  return `"${term.not ? '!' : ''}${parts.join('|')}"`;
}

/** Terms for a list of parts: one OR term for "any", one term per part for "all". */
export function combine(parts: readonly string[], mode: MatchMode): Term[] {
  const clean = cleanParts(parts);
  if (!clean.length) return [];
  return mode === 'all' ? clean.map((p) => ({ parts: [p] })) : [{ parts: clean }];
}

/** A negated term that excludes items matching any part. */
export const noneOf = (parts: readonly string[]): Term[] => {
  const clean = cleanParts(parts);
  return clean.length ? [{ parts: clean, not: true }] : [];
};

/** Joins terms with spaces, which the search box reads as AND; extra text goes last as typed. */
export function compose(terms: readonly Term[], extra = ''): string {
  const out = terms.map(renderTerm).filter(Boolean);
  const tail = extra.trim();
  if (tail) out.push(tail);
  return out.join(' ');
}

export interface LengthCheck {
  length: number;
  limit: number;
  over: boolean;
}

/** Counts characters as the search box does and flags text above the limit. */
export function checkLength(text: string, limit = SEARCH_LIMIT): LengthCheck {
  const length = [...text].length;
  return { length, limit, over: length > limit };
}
