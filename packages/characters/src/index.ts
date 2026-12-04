import type { HttpClient } from '@divbelt/net';

export interface CharacterSummary {
  name: string;
  level: number;
  /** Ascendancy when chosen, else the base class. */
  className: string;
  league: string;
  leagueSlug: string;
  updated: string | null;
  isCurrent: boolean;
  /** poe.ninja shows full details only for characters it lists. */
  listed: boolean;
}

interface RawCharacter {
  name?: string;
  level?: number;
  className?: string;
  league?: string;
  leagueUrl?: string;
  updated?: string;
  isCurrent?: boolean;
  eligibility?: { type?: string };
}

export class CharacterError extends Error {}

/** Normalizes "Name#1234" (or "Name-1234") to the tag form; null when the text is not an account tag. */
export function normalizeAccountTag(input: string): string | null {
  const m = /^\s*([^\s#-][^\s#]*?)[#-](\d{3,5})\s*$/.exec(input);
  return m ? `${m[1]}#${m[2]}` : null;
}

/** The public character list of an account from poe.ninja, highest level first. */
export async function fetchCharacters(http: HttpClient, account: string): Promise<CharacterSummary[]> {
  const tag = normalizeAccountTag(account);
  if (!tag) throw new CharacterError('Enter an account tag such as Name#1234.');
  const slug = encodeURIComponent(tag.replace('#', '-'));
  let data: unknown;
  try {
    data = (await http.getJson<unknown>(`https://poe.ninja/poe2/api/profile/characters/${slug}/0`)).data;
  } catch {
    throw new CharacterError(
      'poe.ninja did not return characters for this account. The profile may be private.',
    );
  }
  if (!Array.isArray(data))
    throw new CharacterError('poe.ninja returned no public character list for this account.');
  return (data as RawCharacter[])
    .filter((r) => typeof r.name === 'string' && r.name.length > 0)
    .map((r) => ({
      name: r.name!,
      level: Number(r.level) || 0,
      className: r.className ?? '',
      league: r.league ?? r.leagueUrl ?? '',
      leagueSlug: r.leagueUrl ?? '',
      updated: r.updated ?? null,
      isCurrent: !!r.isCurrent,
      listed: r.eligibility?.type === 'listed',
    }))
    .sort((a, b) => b.level - a.level);
}

/** The base class an ascendancy belongs to, for grouping; unknown names map to themselves. */
export const ASCENDANCY_CLASS: Record<string, string> = {
  Titan: 'Warrior',
  Warbringer: 'Warrior',
  'Smith of Kitava': 'Warrior',
  Witchhunter: 'Mercenary',
  'Gemling Legionnaire': 'Mercenary',
  Tactician: 'Mercenary',
  Invoker: 'Monk',
  'Acolyte of Chayula': 'Monk',
  Deadeye: 'Ranger',
  Pathfinder: 'Ranger',
  Infernalist: 'Witch',
  'Blood Mage': 'Witch',
  Lich: 'Witch',
  Stormweaver: 'Sorceress',
  Chronomancer: 'Sorceress',
  'Disciple of Varashta': 'Sorceress',
  Amazon: 'Huntress',
  Ritualist: 'Huntress',
  Shaman: 'Druid',
  Oracle: 'Druid',
};

export const baseClassOf = (className: string): string => ASCENDANCY_CLASS[className] ?? className;
