import type { Pair, PairDay, Rates } from './types';

export const NINJA = 'https://poe.ninja/poe2/api/economy/exchange/current';
const CDN = 'https://web.poecdn.com';
export const DAY_MS = 86_400_000;

export interface NinjaCore {
  rates: Record<string, number>;
  primary: string;
}

export interface NinjaOverview {
  core: NinjaCore;
  lines: Array<{
    id: string;
    primaryValue: number;
    volumePrimaryValue?: number;
    sparkline?: { totalChange: number; data: Array<number | null> };
  }>;
  items: Array<{ id: string; name: string; image?: string; detailsId?: string }>;
}

export interface NinjaDetails {
  core?: NinjaCore;
  pairs: Array<{
    id: string;
    rate?: number;
    volumePrimaryValue?: number;
    history?: Array<{ timestamp: string; rate: number; volumePrimaryValue?: number }>;
  }>;
}

/** One exchange item from an overview, with values in divine orbs. */
export interface MarketItem {
  key: string;
  category: string;
  id: string;
  name: string;
  icon: string | null;
  detailsId: string | null;
  value: number;
  volume: number;
  change: number | null;
  sparkline: Array<number | null>;
}

export const itemKey = (category: string, id: string): string => `${category}:${id}`;

export const overviewUrl = (league: string, category: string): string =>
  `${NINJA}/overview?league=${encodeURIComponent(league)}&type=${encodeURIComponent(category)}`;

export const detailsUrl = (league: string, category: string, detailsId: string): string =>
  `${NINJA}/details?league=${encodeURIComponent(league)}&type=${encodeURIComponent(category)}&id=${encodeURIComponent(detailsId)}`;

/** Divine orbs per unit of the core's primary currency. */
export function primaryFactor(core: NinjaCore | undefined): number {
  if (!core || core.primary === 'divine') return 1;
  const per = core.rates[core.primary];
  return per && per > 0 ? 1 / per : 1;
}

/** Exalted and chaos orbs per divine orb from a core block. */
export function coreRates(core: NinjaCore | undefined): Rates {
  if (!core) return { exalted: 0, chaos: 0 };
  const f = primaryFactor(core);
  const per = (k: string) => (core.primary === k ? 1 / f : (core.rates[k] ?? 0) / f);
  return { exalted: per('exalted'), chaos: per('chaos') };
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** Exchange items of one overview, valued in divine orbs. */
export function readOverview(o: NinjaOverview, category: string): MarketItem[] {
  const f = primaryFactor(o.core);
  const items = new Map((o.items ?? []).map((i) => [i.id, i]));
  return (o.lines ?? []).flatMap((l) => {
    const it = items.get(l.id);
    if (!it || !(num(l.primaryValue) > 0)) return [];
    return [
      {
        key: itemKey(category, l.id),
        category,
        id: l.id,
        name: it.name,
        icon: it.image ? (it.image.startsWith('http') ? it.image : CDN + it.image) : null,
        detailsId: it.detailsId ?? null,
        value: l.primaryValue * f,
        volume: num(l.volumePrimaryValue) * f,
        change: typeof l.sparkline?.totalChange === 'number' ? l.sparkline.totalChange : null,
        sparkline: l.sparkline?.data ?? [],
      },
    ];
  });
}

/** Markets of one item: current rate and volume, and daily history oldest first. */
export function readPairs(d: NinjaDetails): PairDetailRaw[] {
  const f = primaryFactor(d.core);
  return (Array.isArray(d.pairs) ? d.pairs : []).map((p) => ({
    currency: p.id,
    rate: num(p.rate),
    volume: num(p.volumePrimaryValue) * f,
    history: readHistory(p.history ?? [], f),
  }));
}

/** A market as read, before it is valued. */
export interface PairDetailRaw extends Pair {
  history: PairDay[];
}

function readHistory(rows: NonNullable<NinjaDetails['pairs'][number]['history']>, factor: number): PairDay[] {
  const byDay = new Map<number, PairDay>();
  for (const h of rows) {
    const day = Math.floor(Date.parse(h.timestamp) / DAY_MS);
    if (!Number.isFinite(day) || !(num(h.rate) > 0)) continue;
    byDay.set(day, { day, rate: h.rate, volume: num(h.volumePrimaryValue) * factor });
  }
  return [...byDay.values()].sort((a, b) => a.day - b.day);
}
