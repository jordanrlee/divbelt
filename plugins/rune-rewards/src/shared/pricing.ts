import type { ParsedReward, PricedReward, UnitInfo, UnitKey } from './types';

/** The parts of a price list entry that pricing reads. */
export interface PriceItem {
  name: string;
  detailsId: string | null;
  /** Price in divine orbs. */
  value: number;
  icon: string | null;
}

export interface PriceSource {
  items: PriceItem[];
  /** Exalted and chaos orbs per divine orb. */
  rates: { exalted: number; chaos: number };
}

/** A lookup form of a name: no count, quotes, accents or dashes, lower case, single spaces. */
export function lookupKey(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .trim()
    .replace(/^\d+\s*x\s+/i, '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[‘’`']/g, '')
    .replace(/[-_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Match score of one price item for a lookup key: exact name, exact id, then partial matches. */
function score(item: PriceItem, query: string): number {
  const name = lookupKey(item.name);
  const id = lookupKey(item.detailsId);
  let s = 0;
  if (name === query) s += 1000;
  if (id === query) s += 900;
  // short keys such as "orb" would match half the list
  if (query.length >= 5) {
    if (name.includes(query)) s += 500;
    if (id.includes(query)) s += 400;
  }
  return s;
}

/** The best price item for a reward name, or undefined when nothing matches well enough. */
export function findPrice(items: PriceItem[], name: string): PriceItem | undefined {
  const query = lookupKey(name);
  if (!query) return undefined;
  let best: { item: PriceItem; score: number } | undefined;
  for (const item of items) {
    const s = score(item, query);
    if (s < 500) continue;
    const better =
      !best ||
      s > best.score ||
      (s === best.score && item.value > best.item.value) ||
      (s === best.score && item.value === best.item.value && item.name < best.item.name);
    if (better) best = { item, score: s };
  }
  return best?.item;
}

/** Edit distance between two strings, stopping early above `max`. */
export function distance(a: string, b: string, max = Infinity): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      low = Math.min(low, v);
    }
    if (low > max) return max + 1;
    prev = cur;
  }
  return prev[b.length]!;
}

const compactKey = (s: string) => lookupKey(s).replace(/ /g, '');

/** Edits allowed for a key of this length: none for short keys, then about one in eight. */
const allowedEdits = (n: number) => (n < 6 ? 0 : Math.max(1, Math.floor(n / 8)));

/** Snaps an OCR name to the single known name within a few edits, ignoring spaces; else keeps it. */
export function correctName(name: string, known: readonly string[]): string {
  const key = compactKey(name);
  if (!key) return name;
  const max = allowedEdits(key.length);
  let best: string | null = null;
  let bestD = max + 1;
  let tie = false;
  for (const k of known) {
    const d = distance(key, compactKey(k), max);
    if (d < bestD) {
      best = k;
      bestD = d;
      tie = false;
    } else if (d === bestD && best !== null && lookupKey(k) !== lookupKey(best)) tie = true;
  }
  return best !== null && bestD <= max && !tie ? best : name;
}

/** Currencies a price can show in, with their item names. */
const UNIT_NAMES: Record<UnitKey, { name: string; label: string }> = {
  mirror: { name: 'Mirror of Kalandra', label: 'mirror' },
  divine: { name: 'Divine Orb', label: 'div' },
  chaos: { name: 'Chaos Orb', label: 'chaos' },
  exalted: { name: 'Exalted Orb', label: 'ex' },
  alchemy: { name: 'Orb of Alchemy', label: 'alch' },
  regal: { name: 'Regal Orb', label: 'regal' },
  transmutation: { name: 'Orb of Transmutation', label: 'transmute' },
  augmentation: { name: 'Orb of Augmentation', label: 'aug' },
};

/** Units a total may switch to, the most valuable first. */
const LADDER: readonly UnitKey[] = ['mirror', 'divine', 'chaos', 'exalted'];

/** A reward that is itself a currency shows its own count in that currency. */
const NATIVE = new Map<string, UnitKey>([
  ...Object.entries(UNIT_NAMES).map(([k, v]) => [lookupKey(v.name), k as UnitKey] as const),
  [lookupKey('Orb of Augumentation'), 'augmentation'],
]);

/** The display units the price list supports, with their value in divine orbs. */
export function buildUnits(source: PriceSource): UnitInfo[] {
  const out: UnitInfo[] = [];
  for (const [key, u] of Object.entries(UNIT_NAMES) as Array<[UnitKey, { name: string; label: string }]>) {
    const item = source.items.find((i) => lookupKey(i.name) === lookupKey(u.name));
    const divine =
      key === 'divine'
        ? 1
        : key === 'chaos' && source.rates.chaos > 0
          ? 1 / source.rates.chaos
          : key === 'exalted' && source.rates.exalted > 0
            ? 1 / source.rates.exalted
            : (item?.value ?? 0);
    if (Number.isFinite(divine) && divine > 0)
      out.push({ key, label: u.label, name: u.name, divine, icon: item?.icon ?? null });
  }
  return out;
}

/** Short number text: whole numbers when close, else fewer decimals for larger numbers. */
export function formatAmount(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  const near = Math.round(value);
  if (Math.abs(value - near) <= Math.max(0.0001, value * 0.001)) return String(near);
  const digits = value >= 100 ? 0 : value >= 10 ? 1 : value >= 1 ? 2 : 4;
  const s = value.toFixed(digits);
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
}

/** The total in the most valuable unit that reaches one, or the count when the reward is a currency. */
export function displayFor(
  name: string,
  count: number,
  totalDivine: number,
  units: UnitInfo[],
): { amount: string; unit: UnitKey } | null {
  const native = NATIVE.get(lookupKey(name));
  if (native && units.some((u) => u.key === native)) return { amount: formatAmount(count), unit: native };
  const ladder = units.filter((u) => LADDER.includes(u.key)).sort((a, b) => b.divine - a.divine);
  const unit = ladder.find((u) => totalDivine / u.divine >= 1) ?? ladder.at(-1);
  if (!unit) return null;
  return { amount: formatAmount(totalDivine / unit.divine), unit: unit.key };
}

export interface Priced {
  rewards: PricedReward[];
  totalDivine: number;
  highValue: boolean;
}

/** Prices rewards in row order, ranks them by total value and marks the best one. */
export function priceRewards(
  parsed: Array<ParsedReward & { row: number }>,
  source: PriceSource | null,
  known: readonly string[],
): Priced {
  const units = source ? buildUnits(source) : [];
  const rewards: PricedReward[] = parsed.map((p) => {
    const base: PricedReward = {
      ...p,
      status: 'no-price',
      matched: null,
      eachDivine: null,
      totalDivine: null,
      display: null,
      rank: null,
      best: false,
      icon: null,
    };
    if (!p.priceable) return base;
    const name = correctName(p.name, known);
    const item = source ? findPrice(source.items, name) : undefined;
    if (!item) return { ...base, name, status: 'unknown' };
    const total = item.value * p.count;
    return {
      ...base,
      name,
      status: 'priced',
      matched: lookupKey(item.name) === lookupKey(name) ? null : item.name,
      eachDivine: item.value,
      totalDivine: total,
      display: displayFor(name, p.count, total, units),
      icon: item.icon,
    };
  });
  const order = rewards
    .map((r, i) => ({ i, v: r.totalDivine ?? -1 }))
    .filter((x) => x.v >= 0)
    .sort((a, b) => b.v - a.v || a.i - b.i);
  order.forEach((x, n) => (rewards[x.i]!.rank = n + 1));
  const top = order[0];
  if (top && top.v > 0) rewards[top.i]!.best = true;
  const totalDivine = rewards.reduce((s, r) => s + (r.totalDivine ?? 0), 0);
  return { rewards, totalDivine, highValue: !!top && top.v >= 1 };
}
