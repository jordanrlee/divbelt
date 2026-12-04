import { parseGggCharacter, type BuildSnapshot } from '@divbelt/build';
import { splitClass, withAscendancy } from './classes';
import type { GggCharacterRow } from './types';

interface RawListCharacter {
  name?: unknown;
  class?: unknown;
  level?: unknown;
  league?: unknown;
}

export const LIST_PATH = '/character/poe2';

/** The API path of one character of the signed-in account. */
export const characterPath = (name: string): string => `${LIST_PATH}/${encodeURIComponent(name)}`;

/** Reads the character list answer of the GGG API, highest level first. */
export function parseCharacterList(data: unknown): GggCharacterRow[] {
  const list = (data as { characters?: unknown } | null)?.characters;
  if (!Array.isArray(list)) throw new Error('The answer has no character list.');
  return (list as RawListCharacter[])
    .filter((c) => typeof c?.name === 'string' && c.name.length > 0)
    .map((c) => ({
      name: c.name as string,
      ...splitClass(typeof c.class === 'string' ? c.class : ''),
      level: Number(c.level) || 0,
      league: typeof c.league === 'string' ? c.league : '',
    }))
    .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name));
}

/** Reads character JSON in the GGG API format into a build; throws BuildParseError when it is not one. */
export function importCharacterJson(json: string, origin: string): BuildSnapshot {
  return withAscendancy(parseGggCharacter(json, origin));
}
