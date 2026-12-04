import type { Outcome } from './types';

export const TRADE_HOME = 'https://www.pathofexile.com/trade2/';

const KINDS = new Set(['search', 'exchange', 'bulk']);
const NOT_TRADE = `Trade links start with ${TRADE_HOME}`;

/** Checks that text is a trade2 search, exchange or bulk link and returns it in a clean form. */
export function checkTradeUrl(raw: string): Outcome<string> {
  const text = raw.trim();
  if (!text) return { ok: false, error: 'Paste a trade link.' };
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return { ok: false, error: 'That is not a web address.' };
  }
  if (
    url.protocol !== 'https:' ||
    url.hostname !== 'www.pathofexile.com' ||
    url.port ||
    url.username ||
    url.password
  )
    return { ok: false, error: NOT_TRADE };
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts[0] !== 'trade2') return { ok: false, error: NOT_TRADE };
  if (!KINDS.has(parts[1] ?? ''))
    return { ok: false, error: 'Only search, exchange and bulk links can be saved.' };
  if (parts[2] !== 'poe2') return { ok: false, error: 'This link is not for Path of Exile 2.' };
  const league = decode(parts[3] ?? '');
  if (!league.trim()) return { ok: false, error: 'The link has no league.' };
  if (/[{}]/.test(league) || /[{}]/.test(decode(parts[4] ?? '')))
    return { ok: false, error: 'The link has a placeholder in it.' };
  if (parts.length > 5) return { ok: false, error: NOT_TRADE };
  url.hash = '';
  return { ok: true, value: url.href };
}

/** The league a trade link searches in, or null for text that is not a trade link. */
export function linkLeague(url: string): string | null {
  try {
    const parts = new URL(url).pathname.split('/').filter(Boolean);
    return parts[0] === 'trade2' && parts[3] ? decode(parts[3]) : null;
  } catch {
    return null;
  }
}

/** Rewrites older link forms: league placeholders, the first trade site path, http and the bare host. */
export function upgradeLegacyUrl(raw: string, league: string): string {
  return raw
    .trim()
    .replace(/\{league\}/gi, encodeURIComponent(league))
    .replace(/^http:\/\//i, 'https://')
    .replace(/^https:\/\/pathofexile\.com\//i, 'https://www.pathofexile.com/')
    .replace(
      /^(https:\/\/www\.pathofexile\.com)\/trade\/(search|exchange|bulk)\/poe2\//i,
      '$1/trade2/$2/poe2/',
    );
}

const decode = (s: string): string => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};
