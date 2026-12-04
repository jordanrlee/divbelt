import type { BuildSnapshot } from '@divbelt/build';
import { normalizeAccountTag } from '@divbelt/characters';

/** The poe.ninja page of one character, or the account's profile page when the league is unknown. */
export function characterUrl(account: string, leagueSlug: string, name: string): string | null {
  const tag = normalizeAccountTag(account);
  if (!tag || !name) return null;
  const acc = encodeURIComponent(tag.replace('#', '-'));
  if (!leagueSlug) return `https://poe.ninja/poe2/profile/${acc}`;
  const league = encodeURIComponent(leagueSlug);
  return `https://poe.ninja/poe2/builds/${league}/character/${acc}/${encodeURIComponent(name)}`;
}

/** The poe.ninja character the user opened last. */
export interface NinjaHint {
  name: string;
  league: string;
  /** Ascendancy when chosen, else the base class. */
  className: string;
  url: string;
  at: number;
}

/** How long after opening a character page a pasted code is taken as that character's. */
export const NINJA_HINT_MS = 60 * 60 * 1000;

/** True when a pasted build is the opened character: recent enough and of the same class. */
export function matchesCharacter(hint: NinjaHint, build: BuildSnapshot, now: number): boolean {
  if (build.character || now - hint.at > NINJA_HINT_MS || now < hint.at) return false;
  const want = hint.className.trim().toLowerCase();
  return !!want && [build.ascendancy, build.className].some((c) => c.trim().toLowerCase() === want);
}
