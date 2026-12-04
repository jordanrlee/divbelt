import { compact, formatPrice, type CurrencyUnit, type FormattedPrice } from '@divbelt/economy';
import type { Overview, Rates } from './types';

export const UNITS: ReadonlyArray<{ value: CurrencyUnit; label: string }> = [
  { value: 'divine', label: 'Divine orbs' },
  { value: 'exalted', label: 'Exalted orbs' },
  { value: 'chaos', label: 'Chaos orbs' },
];

export const UNIT_OPTIONS: ReadonlyArray<{ value: CurrencyUnit | 'auto'; label: string }> = [
  { value: 'auto', label: 'Auto' },
  { value: 'divine', label: 'Divine' },
  { value: 'exalted', label: 'Exalted' },
  { value: 'chaos', label: 'Chaos' },
];

/** The price in the chosen unit; with no exchange rates it stays in divine orbs. */
export function price(divine: number, rates: Rates, unit: CurrencyUnit | 'auto'): FormattedPrice {
  const known =
    unit === 'auto' || unit === 'divine' || (unit === 'exalted' ? rates.exalted : rates.chaos) > 0;
  return formatPrice(divine, rates, known ? unit : 'divine');
}

/** Elapsed time as short text: "just now", "12 min", "3 h", "2 days". */
export function ageText(ms: number): string {
  const m = Math.max(0, Math.floor(ms / 60_000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h} h`;
  return `${Math.floor(h / 24)} days`;
}

/** One line about how fresh the prices are, and whether it is a warning. */
export function freshness(o: Overview, now: number): { text: string; warn: boolean } {
  if (o.fetchedAt === null) return { text: o.loading ? 'loading prices' : 'no prices', warn: !o.loading };
  const age = ageText(now - o.fetchedAt);
  const ago = age === 'just now' ? age : `${age} ago`;
  if (o.loading) return { text: `updating, prices from ${ago}`, warn: false };
  if (o.error) return { text: `offline, prices from ${ago}`, warn: true };
  return { text: `updated ${ago}`, warn: o.stale };
}

/** Signed percent text, such as "+12%" or "-3.5%". */
export function changeText(change: number | null): string {
  if (change === null || !Number.isFinite(change)) return '';
  const a = Math.abs(change);
  const s = a >= 10 ? Math.round(a).toString() : a.toFixed(1).replace(/\.0$/, '');
  if (s === '0') return '0%';
  return `${change > 0 ? '+' : '-'}${s}%`;
}

/** Trade activity as text: exchange volume in the shown unit, or the listing count. */
export function activityText(
  row: { volume: number | null; listings: number | null },
  rates: Rates,
  unit: CurrencyUnit | 'auto',
): string {
  if (row.volume !== null) {
    const p = price(row.volume, rates, unit);
    return `${p.amount} ${p.unit} traded a day`;
  }
  if (row.listings !== null) return `${row.listings} listed`;
  return '';
}

/** Converts an amount of one priced thing into another, both given in divine orbs each. */
export function convertAmount(amount: number, fromDivine: number, toDivine: number): number | null {
  if (!Number.isFinite(amount) || !(fromDivine > 0) || !(toDivine > 0)) return null;
  return (amount * fromDivine) / toDivine;
}

export const amountText = (n: number | null): string => (n === null ? '-' : compact(n));

/** Parses a typed amount; commas and spaces are allowed as group marks. */
export function parseAmount(text: string): number | null {
  const t = text.replace(/[\s,]/g, '');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
