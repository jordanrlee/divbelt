import type { CurrencyUnit, EconomySnapshot, PriceEntry, UniqueDetail } from './types';

const key = (s: string) => s.trim().toLowerCase();

/** Name lookups over a snapshot: exchange items by name, uniques by name and base. */
export class PriceIndex {
  private readonly byName = new Map<string, PriceEntry[]>();
  private readonly byId = new Map<string, PriceEntry>();
  private readonly uniques = new Map<string, UniqueDetail>();

  constructor(readonly snapshot: EconomySnapshot) {
    for (const u of snapshot.uniques ?? [])
      if (!this.uniques.has(key(u.name))) this.uniques.set(key(u.name), u);
    for (const e of snapshot.entries) {
      if (!e.baseType && !this.byId.has(e.id)) this.byId.set(e.id, e);
      const list = this.byName.get(key(e.name));
      if (list) list.push(e);
      else this.byName.set(key(e.name), [e]);
    }
  }

  /** The best entry for an item: same base and corruption state when known, then the most listed. */
  find(name: string, opts: { baseType?: string | null; corrupted?: boolean } = {}): PriceEntry | undefined {
    let list = this.byName.get(key(name)) ?? [];
    if (opts.baseType) {
      const same = list.filter((e) => !e.baseType || key(e.baseType) === key(opts.baseType!));
      if (same.length) list = same;
    }
    if (opts.corrupted !== undefined) {
      const same = list.filter((e) => e.corrupted === opts.corrupted);
      if (same.length) list = same;
    }
    return [...list].sort((a, b) => (b.listings ?? 0) - (a.listings ?? 0))[0];
  }

  /** A unique's base and mod lines; undefined when poe.ninja lists no copy of it in the league. */
  uniqueDetail(name: string): UniqueDetail | undefined {
    return this.uniques.get(key(name));
  }

  get size(): number {
    return this.snapshot.entries.length;
  }

  /** Divine value of one unit of an exchange currency id, such as "exalted" from trade listings. */
  divineValueOf(currencyId: string): number | null {
    if (currencyId === 'divine') return 1;
    return this.byId.get(currencyId)?.value ?? null;
  }
}

/** Converts a divine-orb value to another unit. */
export function fromDivine(value: number, unit: CurrencyUnit, rates: EconomySnapshot['rates']): number {
  if (unit === 'divine') return value;
  const r = unit === 'exalted' ? rates.exalted : rates.chaos;
  return value * r;
}

export function toDivine(value: number, unit: CurrencyUnit, rates: EconomySnapshot['rates']): number {
  if (unit === 'divine') return value;
  const r = unit === 'exalted' ? rates.exalted : rates.chaos;
  return r ? value / r : 0;
}

export interface FormattedPrice {
  amount: string;
  unit: CurrencyUnit;
  /** Exact number behind the shown amount, for tooltips. */
  value: number;
}

/** Picks a readable unit: divine from one divine up, else exalted, unless a unit is forced. */
export function formatPrice(
  divineValue: number,
  rates: EconomySnapshot['rates'],
  unit: CurrencyUnit | 'auto' = 'auto',
): FormattedPrice {
  const u: CurrencyUnit = unit !== 'auto' ? unit : divineValue >= 1 || !rates.exalted ? 'divine' : 'exalted';
  const value = fromDivine(divineValue, u, rates);
  return { amount: compact(value), unit: u, value };
}

/** Short number text: 1 decimal below 10, whole numbers above, k for thousands. */
export function compact(n: number): string {
  const a = Math.abs(n);
  if (a >= 10_000) return `${(n / 1000).toFixed(a >= 100_000 ? 0 : 1)}k`;
  if (a >= 100) return Math.round(n).toString();
  if (a >= 10) return n.toFixed(0);
  if (a >= 1) return trimZero(n.toFixed(1));
  if (a === 0) return '0';
  return trimZero(n.toFixed(a >= 0.1 ? 2 : 3));
}

const trimZero = (s: string) => (s.includes('.') ? s.replace(/\.?0+$/, '') : s);

/** Cumulative series from the daily percent changes, for drawing a sparkline. */
export function sparklineSeries(changes: Array<number | null>): number[] {
  return changes.map((c) => c ?? Number.NaN).filter((c) => !Number.isNaN(c));
}
