import { normalizeAccountTag, type CharacterSummary } from '@divbelt/characters';
import type { KvStore } from '@divbelt/storage';

export interface CachedCharacters {
  account: string;
  fetchedAt: number;
  characters: CharacterSummary[];
}

const KEY = 'characters';

const accountKey = (account: string): string => normalizeAccountTag(account) ?? account.trim();

/** The last character list fetched for this account, or null. */
export function readCache(store: KvStore, account: string): CachedCharacters | null {
  const hit = store.get<CachedCharacters | null>(KEY, null);
  if (!hit || !Array.isArray(hit.characters) || typeof hit.fetchedAt !== 'number') return null;
  return accountKey(String(hit.account)) === accountKey(account) ? hit : null;
}

/** Keeps one list: the newest fetch replaces the old one. */
export function writeCache(
  store: KvStore,
  account: string,
  characters: CharacterSummary[],
  now: number,
): CachedCharacters {
  const entry: CachedCharacters = { account: accountKey(account), fetchedAt: now, characters };
  store.set(KEY, entry);
  return entry;
}
