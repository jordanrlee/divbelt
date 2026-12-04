import { baseClassOf, type CharacterSummary } from '@divbelt/characters';
import { CLASSES, leagueSlug } from './classes';

export interface ClassGroup {
  baseClass: string;
  characters: CharacterSummary[];
}

/** True when the character plays in the league, matched by name or by poe.ninja slug. */
export const inLeague = (c: CharacterSummary, league: string): boolean =>
  !!league && (c.league === league || (!!c.leagueSlug && c.leagueSlug === leagueSlug(league)));

/** The distinct leagues of the characters, sorted by name. */
export const leaguesOf = (chars: readonly CharacterSummary[]): string[] =>
  [...new Set(chars.map((c) => c.league).filter(Boolean))].sort((a, b) => a.localeCompare(b));

/** The characters of one league; an empty league keeps them all. */
export const filterByLeague = (chars: readonly CharacterSummary[], league: string): CharacterSummary[] =>
  league ? chars.filter((c) => c.league === league) : [...chars];

/** Characters under their base class, in class order, highest level first; unknown classes come last. */
export function groupByClass(chars: readonly CharacterSummary[]): ClassGroup[] {
  const groups = new Map<string, CharacterSummary[]>();
  for (const c of chars) {
    const base = baseClassOf(c.className) || 'Unknown class';
    groups.set(base, [...(groups.get(base) ?? []), c]);
  }
  const order = (name: string) => {
    const i = CLASSES.findIndex((c) => c.name === name);
    return i < 0 ? CLASSES.length : i;
  };
  return [...groups.entries()]
    .map(([baseClass, list]) => ({
      baseClass,
      characters: list.sort((a, b) => b.level - a.level || a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => order(a.baseClass) - order(b.baseClass) || a.baseClass.localeCompare(b.baseClass));
}

/** How long ago the list was fetched, such as "Updated 5 min ago". */
export function updatedText(fetchedAt: number | null, now: number): string {
  if (fetchedAt === null) return 'Not loaded yet';
  const m = Math.max(0, Math.round((now - fetchedAt) / 60000));
  if (m < 1) return 'Updated just now';
  if (m < 60) return `Updated ${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `Updated ${h} h ago` : `Updated ${Math.round(h / 24)} d ago`;
}
