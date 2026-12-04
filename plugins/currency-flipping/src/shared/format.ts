import type { Liquidity } from './types';

const CURRENCY: Record<string, { name: string; short: string }> = {
  divine: { name: 'Divine orbs', short: 'div' },
  exalted: { name: 'Exalted orbs', short: 'ex' },
  chaos: { name: 'Chaos orbs', short: 'c' },
};

export const currencyName = (id: string): string =>
  CURRENCY[id]?.name ?? id.charAt(0).toUpperCase() + id.slice(1).replace(/-/g, ' ');

export const currencyShort = (id: string): string => CURRENCY[id]?.short ?? id;

export const LIQUIDITY_LABEL: Record<Liquidity, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  thin: 'Thin',
};

/** A percent with its sign and one decimal below 100, such as "+4.2%"; above 999 it reads "+999%+". */
export function pctText(pct: number | null): string {
  if (pct === null || !Number.isFinite(pct)) return '-';
  const a = Math.abs(pct);
  if (a > 999) return `${pct > 0 ? '+' : '-'}999%+`;
  const body = a >= 100 ? Math.round(a).toString() : a.toFixed(1).replace(/\.0$/, '');
  if (body === '0') return '0%';
  return `${pct > 0 ? '+' : '-'}${body}%`;
}

/** A fraction such as 0.042 as "+4.2%". */
export const ratioText = (r: number | null): string => pctText(r === null ? null : r * 100);

/** A number for a rate or an amount: up to four significant digits, no trailing zeros. */
export function amountText(n: number | null): string {
  if (n === null || !Number.isFinite(n)) return '-';
  const a = Math.abs(n);
  if (a >= 10_000) return `${(n / 1000).toFixed(a >= 100_000 ? 0 : 1).replace(/\.0$/, '')}k`;
  if (a >= 100) return Math.round(n).toString();
  if (a === 0) return '0';
  const digits = a >= 10 ? 1 : a >= 1 ? 2 : Math.min(6, 3 - Math.floor(Math.log10(a)));
  return n.toFixed(digits).replace(/\.?0+$/, '');
}

/** Reads a typed amount; commas count as decimal points. */
export function parseAmount(s: string): number | null {
  const t = s.trim().replace(',', '.');
  if (!/^\d*\.?\d+$|^\d+\.$/.test(t)) return null;
  const n = Number(t);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** "updated 5 min ago" for the age of the data. */
export function ageText(fetchedAt: number, now: number): string {
  const min = Math.max(0, Math.round((now - fetchedAt) / 60_000));
  if (min < 1) return 'updated just now';
  if (min < 60) return `updated ${min} min ago`;
  const h = Math.round(min / 60);
  return `updated ${h} ${h === 1 ? 'hour' : 'hours'} ago`;
}
