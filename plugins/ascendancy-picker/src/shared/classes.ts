import { ASCENDANCY_CLASS } from '@divbelt/characters';
import type { Outcome } from './types';

export interface ClassEntry {
  name: string;
  ascendancies: string[];
}

/** Every base class with its ascendancies, in a stable order. */
export const CLASSES: readonly ClassEntry[] = Object.entries(ASCENDANCY_CLASS).reduce<ClassEntry[]>(
  (list, [ascendancy, base]) => {
    const entry = list.find((c) => c.name === base);
    if (entry) entry.ascendancies.push(ascendancy);
    else list.push({ name: base, ascendancies: [ascendancy] });
    return list;
  },
  [],
);

export const isAscendancy = (name: string): boolean => Object.hasOwn(ASCENDANCY_CLASS, name);

/** The league as it appears in poe.ninja paths, such as "runesofaldur". */
export const leagueSlug = (league: string): string => league.toLowerCase().replace(/\s+/g, '');

/** The poe.ninja builds page for one ascendancy in a league. */
export const buildsUrl = (league: string, ascendancy: string): string =>
  `https://poe.ninja/poe2/builds/${encodeURIComponent(leagueSlug(league))}?class=${encodeURIComponent(ascendancy)}`;

/** Accepts only https links on poe.ninja. */
export function checkNinjaUrl(raw: string): Outcome<string> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, error: 'That is not a valid link.' };
  }
  if (url.protocol !== 'https:' || url.hostname !== 'poe.ninja' || url.username || url.password)
    return { ok: false, error: 'Only poe.ninja links open from here.' };
  return { ok: true, value: url.toString() };
}
