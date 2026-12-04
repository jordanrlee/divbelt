import type { Flip, Liquidity, Pair, PairValue, Rates, RoundTrip } from './types';

/** Units of a currency per divine orb; null for a currency without a core rate. */
export function perDivine(currency: string, rates: Rates): number | null {
  if (currency === 'divine') return 1;
  const r = currency === 'exalted' ? rates.exalted : currency === 'chaos' ? rates.chaos : 0;
  return r > 0 ? r : null;
}

/** Pairs with a usable rate, each valued in divine orbs per item, cheapest first. */
export function pairValues<T extends Pair>(pairs: readonly T[], rates: Rates): Array<T & PairValue> {
  const out: Array<T & PairValue> = [];
  for (const p of pairs) {
    const per = perDivine(p.currency, rates);
    if (!per || !(p.rate > 0) || !Number.isFinite(p.rate)) continue;
    out.push({ ...p, value: p.rate / per });
  }
  return out.sort((a, b) => a.value - b.value);
}

/**
 * Sell value over buy value above which a flip is marked as not real. The ratio equals the gap between the
 * exchange rate the two markets imply and the core rate; the core currencies themselves trade within about 5%.
 */
export const SUSPECT_RATIO = 1.5;

/** What is left of one unit after a trade at the given percent cost. */
export const keep = (costPct: number): number => 1 - Math.min(Math.max(costPct, 0), 50) / 100;

/**
 * Buys the item in its cheapest market and sells it in its dearest one.
 * The net result counts three trades: buy, sell, and the change back into the buy currency.
 */
export function bestFlip(pairs: readonly Pair[], rates: Rates, costPct: number): Flip | null {
  const traded = pairValues(
    pairs.filter((p) => p.volume > 0),
    rates,
  );
  if (traded.length < 2) return null;
  const buy = traded[0]!;
  const sell = traded[traded.length - 1]!;
  const ratio = sell.value / buy.value;
  return {
    buy,
    sell,
    gross: ratio - 1,
    net: ratio * keep(costPct) ** 3 - 1,
    volume: Math.min(buy.volume, sell.volume),
    suspect: ratio > SUSPECT_RATIO,
  };
}

/** Follows a stake in the buy currency through the three trades of a flip. */
export function roundTrip(amount: number, flip: Flip, rates: Rates, costPct: number): RoundTrip | null {
  const buyPer = perDivine(flip.buy.currency, rates);
  const sellPer = perDivine(flip.sell.currency, rates);
  if (!(amount > 0) || !buyPer || !sellPer) return null;
  const k = keep(costPct);
  const items = (amount / flip.buy.rate) * k;
  const proceeds = items * flip.sell.rate * k;
  const back = proceeds * (buyPer / sellPer) * k;
  const profit = back - amount;
  return { amount, items, proceeds, back, profit, ratio: profit / amount };
}

/** 0 to 100 from the daily volume in divine orbs, on a log scale: 9 is 25, 99 is 50, 999 is 75. */
export function liquidityScore(volume: number): number {
  if (!(volume > 0)) return 0;
  return Math.min(100, Math.max(0, (Math.log10(volume + 1) / 4) * 100));
}

export function liquidityOf(score: number): Liquidity {
  if (score >= 60) return 'high';
  if (score >= 35) return 'medium';
  if (score >= 15) return 'low';
  return 'thin';
}

/** Ranking score: the net spread in percent, weighted by liquidity; negative spreads score 0. */
export function flipScore(flip: Flip | null, liquidity: number): number {
  if (!flip) return -1;
  return Math.max(0, flip.net * 100) * (liquidity / 100);
}
