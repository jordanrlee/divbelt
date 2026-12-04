/** The words of a search, lower case; empty when the search is blank. */
export const searchWords = (query: string): string[] => query.toLowerCase().split(/\s+/).filter(Boolean);

/** True when every word of the search is in one of the texts; a blank search matches everything. */
export function matchesSearch(query: string | string[], ...texts: Array<string | null | undefined>): boolean {
  const words = Array.isArray(query) ? query : searchWords(query);
  if (!words.length) return true;
  const hay = texts.filter(Boolean).join('\n').toLowerCase();
  return words.every((w) => hay.includes(w));
}
