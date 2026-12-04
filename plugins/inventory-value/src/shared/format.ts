/** Short age text such as "4 min", "3 h" or "2 d". */
export function ageText(ms: number): string {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
}

export const dateTime = (t: number): string =>
  new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export const shortDate = (t: number): string =>
  new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** The price status line: where prices come from, how old they are, and why they may be missing. */
export function pricesText(
  league: string,
  prices: { fetchedAt: number | null; stale: boolean; error: string | null },
  now: number,
): string {
  if (prices.fetchedAt === null)
    return prices.error
      ? 'Prices could not be loaded. You are offline or poe.ninja is down. Items stay unpriced until prices load.'
      : `${league}, loading prices from poe.ninja`;
  const age = `${league}, prices from poe.ninja ${ageText(now - prices.fetchedAt)}`;
  if (prices.error) return `${age}. Could not refresh them, so they may be out of date.`;
  return prices.stale ? `${age}, refreshing` : age;
}
