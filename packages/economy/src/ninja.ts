import type { HttpClient } from '@divbelt/net';
import type { EconomySnapshot, League, PriceEntry, PricePoint, UniqueDetail, UniqueModLine } from './types';

export const NINJA = 'https://poe.ninja/poe2/api/economy';

/** Exchange categories: currency-like items priced by the in-game exchange. */
export const EXCHANGE_TYPES = [
  'Currency',
  'Fragments',
  'Runes',
  'Essences',
  'Omens',
  'UncutGems',
  'Idols',
  'SoulCores',
  'Ritual',
  'Expedition',
  'Delirium',
  'Breach',
  'Abyss',
  'LineageSupportGems',
  'Talismans',
  'Waystones',
] as const;

/** Stash categories: uniques priced from public listings. */
export const UNIQUE_TYPES = [
  'UniqueWeapons',
  'UniqueArmours',
  'UniqueAccessories',
  'UniqueJewels',
  'UniqueFlasks',
  'UniqueCharms',
  'UniqueSanctumRelics',
  'UniqueTablets',
] as const;

interface ExchangeOverview {
  core: { rates: Record<string, number>; primary: string };
  lines: Array<{
    id: string;
    primaryValue: number;
    volumePrimaryValue?: number;
    sparkline?: { totalChange: number; data: Array<number | null> };
  }>;
  items: Array<{ id: string; name: string; image?: string; category: string; detailsId?: string }>;
}

interface NinjaModLine {
  text: string;
  optional?: boolean;
}

interface StashLine {
  id: number;
  name: string;
  baseType?: string;
  icon?: string;
  category: string;
  primaryValue: number;
  listingCount?: number;
  corrupted?: boolean;
  sparkLine?: { totalChange: number; data: Array<number | null> };
  flavourText?: string;
  levelRequired?: number;
  implicitModifiers?: NinjaModLine[];
  explicitModifiers?: NinjaModLine[];
  grantedSkillModifiers?: NinjaModLine[];
  utilityModifiers?: NinjaModLine[];
  propertyModifiers?: NinjaModLine[];
  requirementModifiers?: NinjaModLine[];
  limitedTo?: number;
  radius?: string;
}

interface StashOverview {
  core: { rates: Record<string, number>; primary: string };
  lines: StashLine[];
}

const CDN = 'https://web.poecdn.com';

/** Converts one exchange overview to price entries in divine orbs. */
export function readExchange(o: ExchangeOverview, group: string): PriceEntry[] {
  const toDivine = unitFactor(o.core);
  const items = new Map(o.items.map((i) => [i.id, i]));
  return o.lines.flatMap((l) => {
    const it = items.get(l.id);
    if (!it || !Number.isFinite(l.primaryValue)) return [];
    return [
      {
        id: l.id,
        name: it.name,
        baseType: null,
        category: it.category || group,
        group,
        detailsId: it.detailsId ?? null,
        value: l.primaryValue * toDivine,
        volume: l.volumePrimaryValue === undefined ? null : l.volumePrimaryValue * toDivine,
        listings: null,
        change: l.sparkline?.totalChange ?? null,
        sparkline: l.sparkline?.data ?? [],
        icon: it.image ? (it.image.startsWith('http') ? it.image : CDN + it.image) : null,
        corrupted: false,
      },
    ];
  });
}

/** Converts one unique overview to price entries in divine orbs. */
export function readStash(o: StashOverview, group: string): PriceEntry[] {
  const toDivine = unitFactor(o.core);
  return o.lines
    .filter((l) => Number.isFinite(l.primaryValue))
    .map((l) => ({
      id: String(l.id),
      name: l.name,
      baseType: l.baseType ?? null,
      category: l.category || group,
      group,
      detailsId: null,
      value: l.primaryValue * toDivine,
      volume: null,
      listings: l.listingCount ?? null,
      change: l.sparkLine?.totalChange ?? null,
      sparkline: l.sparkLine?.data ?? [],
      icon: l.icon ?? null,
      corrupted: l.corrupted ?? false,
    }));
}

const modLines = (ms: NinjaModLine[] | undefined): UniqueModLine[] =>
  (ms ?? []).filter((m) => m.text).map((m) => ({ text: m.text, optional: m.optional === true }));

/** The mod details of each unique in a stash overview: one per name, the uncorrupted most listed copy first. */
export function readUniques(o: StashOverview): UniqueDetail[] {
  const byName = new Map<string, StashLine[]>();
  for (const l of o.lines) {
    if (!l.name || !l.baseType) continue;
    const list = byName.get(l.name) ?? [];
    list.push(l);
    byName.set(l.name, list);
  }
  const out: UniqueDetail[] = [];
  for (const [name, list] of byName) {
    list.sort(
      (a, b) =>
        Number(a.corrupted ?? false) - Number(b.corrupted ?? false) ||
        (b.listingCount ?? 0) - (a.listingCount ?? 0),
    );
    const l = list[0]!;
    out.push({
      name,
      baseType: l.baseType!,
      otherBases: [...new Set(list.map((x) => x.baseType!))].filter((b) => b !== l.baseType),
      levelRequired: typeof l.levelRequired === 'number' ? l.levelRequired : null,
      flavourText: l.flavourText || null,
      implicits: modLines(l.implicitModifiers),
      explicits: modLines(l.explicitModifiers),
      skills: modLines(l.grantedSkillModifiers),
      utility: modLines(l.utilityModifiers),
      properties: modLines(l.propertyModifiers).map((m) => m.text),
      requirements: modLines(l.requirementModifiers).map((m) => m.text),
      limitedTo: typeof l.limitedTo === 'number' ? l.limitedTo : null,
      radius: l.radius || null,
    });
  }
  return out;
}

/** Factor from the overview's primary currency to divine orbs. */
function unitFactor(core: { rates: Record<string, number>; primary: string }): number {
  if (core.primary === 'divine') return 1;
  const perDivine = core.rates[core.primary];
  return perDivine ? 1 / perDivine : 1;
}

/** Fetches every category for a league; a failed category is reported, not fatal. */
export async function fetchSnapshot(
  http: HttpClient,
  league: string,
  now: () => number = Date.now,
): Promise<EconomySnapshot> {
  const q = encodeURIComponent(league);
  const entries: PriceEntry[] = [];
  const uniques: UniqueDetail[] = [];
  const failed: string[] = [];
  let rates = { exalted: 0, chaos: 0 };
  const factors: Record<string, number> = {};
  for (const t of EXCHANGE_TYPES) {
    try {
      const r = await http.getJson<ExchangeOverview>(
        `${NINJA}/exchange/current/overview?league=${q}&type=${t}`,
      );
      if (!r.data) continue;
      entries.push(...readExchange(r.data, t));
      factors[t] = unitFactor(r.data.core);
      if (t === 'Currency') rates = readRates(r.data.core);
    } catch {
      failed.push(t);
    }
  }
  for (const t of UNIQUE_TYPES) {
    try {
      const r = await http.getJson<StashOverview>(
        `${NINJA}/stash/current/item/overview?league=${q}&type=${t}`,
      );
      if (!r.data) continue;
      entries.push(...readStash(r.data, t));
      uniques.push(...readUniques(r.data));
      factors[t] = unitFactor(r.data.core);
    } catch {
      failed.push(t);
    }
  }
  if (!rates.exalted && !rates.chaos && entries.length === 0)
    throw new Error(`No prices for league "${league}".`);
  return { league, fetchedAt: now(), rates, entries, failed, factors, uniques };
}

export function readRates(core: { rates: Record<string, number>; primary: string }): {
  exalted: number;
  chaos: number;
} {
  const f = unitFactor(core);
  // rates are units per primary currency; turn them into units per divine
  const per = (k: string) => (core.primary === k ? 1 / f : (core.rates[k] ?? 0) / f);
  return { exalted: per('exalted'), chaos: per('chaos') };
}

interface TradeLeagues {
  result: Array<{ id: string; realm: string; text: string }>;
}

/** Leagues from the public trade site, current challenge leagues first. */
export async function fetchLeagues(http: HttpClient): Promise<League[]> {
  const r = await http.getJson<TradeLeagues>('https://www.pathofexile.com/api/trade2/data/leagues');
  return (r.data?.result ?? [])
    .filter((l) => l.realm === 'poe2')
    .map((l) => ({
      id: l.id,
      text: l.text,
      hardcore: /^(HC |Hardcore)/i.test(l.id),
      standard: l.id === 'Standard' || l.id === 'Hardcore',
    }));
}

/** The league to use when the user has not picked one: the first softcore challenge league. */
export function defaultLeague(leagues: League[]): string {
  return leagues.find((l) => !l.hardcore && !l.standard)?.id ?? leagues[0]?.id ?? 'Standard';
}

const DAY_MS = 86_400_000;

interface ExchangeDetails {
  pairs: Array<{ id: string; history?: Array<{ timestamp: string; rate: number }> }>;
}

/** Daily prices of one entry in divine orbs, oldest first; empty when poe.ninja has none. */
export async function fetchHistory(
  http: HttpClient,
  league: string,
  entry: Pick<PriceEntry, 'id' | 'group' | 'detailsId'>,
  factor: number,
  now: () => number = Date.now,
): Promise<PricePoint[]> {
  const q = encodeURIComponent(league);
  const type = encodeURIComponent(entry.group);
  if (entry.detailsId) {
    const r = await http.getJson<ExchangeDetails>(
      `${NINJA}/exchange/current/details?league=${q}&type=${type}&id=${encodeURIComponent(entry.detailsId)}`,
    );
    // the divine pair gives the rate of one item in divine orbs
    const pair = Array.isArray(r.data?.pairs) ? r.data.pairs.find((p) => p.id === 'divine') : undefined;
    return sortDays(
      (pair?.history ?? []).map((h) => ({
        day: Math.floor(Date.parse(h.timestamp) / DAY_MS),
        value: h.rate,
      })),
    );
  }
  if (!(UNIQUE_TYPES as readonly string[]).includes(entry.group)) return [];
  const r = await http.getJson<Array<{ daysAgo: number; value: number }>>(
    `${NINJA}/stash/current/item/history?league=${q}&type=${type}&id=${encodeURIComponent(entry.id)}`,
  );
  const today = Math.floor(now() / DAY_MS);
  const rows = Array.isArray(r.data) ? r.data : [];
  return sortDays(rows.map((h) => ({ day: today - h.daysAgo, value: h.value * factor })));
}

function sortDays(points: PricePoint[]): PricePoint[] {
  return points
    .filter((p) => Number.isFinite(p.day) && Number.isFinite(p.value) && p.value > 0)
    .sort((a, b) => a.day - b.day);
}
