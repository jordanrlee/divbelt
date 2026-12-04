import { ASCENDANCY_CLASS } from '@divbelt/characters';

export interface ClassEntry {
  name: string;
  ascendancies: string[];
}

/** Every base class of the game with its ascendancies, in a stable order. */
export const CLASSES: readonly ClassEntry[] = Object.entries(ASCENDANCY_CLASS).reduce<ClassEntry[]>(
  (list, [ascendancy, base]) => {
    const entry = list.find((c) => c.name === base);
    if (entry) entry.ascendancies.push(ascendancy);
    else list.push({ name: base, ascendancies: [ascendancy] });
    return list;
  },
  [],
);

/** A class pick: a base class and one of its ascendancies, or '' for any ascendancy. */
export interface ClassPick {
  className: string;
  ascendancy: string;
}

/** True when the class exists and the ascendancy is empty or belongs to it. */
export function isValidPick(p: unknown): p is ClassPick {
  const v = p as ClassPick | null;
  if (!v || typeof v.className !== 'string' || typeof v.ascendancy !== 'string') return false;
  const c = CLASSES.find((x) => x.name === v.className);
  return !!c && (v.ascendancy === '' || c.ascendancies.includes(v.ascendancy));
}

/** The pick for a class field that holds a base class or an ascendancy; null when it is neither. */
export function pickFor(className: string, ascendancy = ''): ClassPick | null {
  const asc = ascendancy || className;
  const base = Object.hasOwn(ASCENDANCY_CLASS, asc) ? ASCENDANCY_CLASS[asc] : undefined;
  if (base) return { className: base, ascendancy: asc };
  return CLASSES.some((c) => c.name === className) ? { className, ascendancy: '' } : null;
}

/** A league of the poe.ninja builds pages, with the slug its links use. */
export interface NinjaLeague {
  name: string;
  slug: string;
}

/** Reads the build leagues of poe.ninja's index state; skips entries without a name and slug. */
export function parseBuildLeagues(data: unknown): NinjaLeague[] {
  const list = (data as { buildLeagues?: unknown } | null)?.buildLeagues;
  if (!Array.isArray(list)) return [];
  return (list as Array<{ name?: unknown; url?: unknown; isPrivate?: unknown }>)
    .filter((l) => typeof l.name === 'string' && typeof l.url === 'string' && /^[a-z0-9-]+$/.test(l.url))
    .filter((l) => l.isPrivate !== true)
    .map((l) => ({ name: l.name as string, slug: l.url as string }));
}

/** The poe.ninja slug of a league: the listed one, else the name in lower case without spaces. */
export function leagueSlug(league: string, leagues: readonly NinjaLeague[]): string {
  const want = league.trim().toLowerCase();
  const hit = leagues.find((l) => l.name.toLowerCase() === want || l.slug === want);
  return hit ? hit.slug : want.replace(/[^a-z0-9]/g, '');
}

/** The poe.ninja builds page of a league filtered to a class, with the passive heatmap shown. */
export function heatmapUrl(slug: string, pick: ClassPick): string {
  const query = new URLSearchParams({ class: pick.ascendancy || pick.className, heatmap: 'true' });
  return `https://poe.ninja/poe2/builds/${encodeURIComponent(slug)}?${query.toString()}`;
}
