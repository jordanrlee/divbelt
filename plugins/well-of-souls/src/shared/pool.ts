import {
  displayText,
  familyKey,
  meaningfulWords,
  numbers,
  scoreChoice,
  scoreTextMatch,
  tierNumber,
  usefulLines,
  valuesFit,
  wordCoverage,
} from './text';
import type { Bone, CandidateView, ChoiceView, Omen } from './types';

/** A mod: id, domain, side, mod level, groups, text, stat ranges, spawn weights, tags. */
export type RawMod = [
  string,
  string,
  string,
  number,
  string[],
  string,
  Array<[number, number]>,
  Array<[string, number]>,
  string[],
];
export interface RawPool {
  itemClass: string;
  tags: string[];
  /** Indexes into the mod list. */
  mods: number[];
  /** Base ids without the "Metadata/Items/" prefix. */
  bases: string[];
}
/** A community tier and weight for a mod on a class: mod index, exact id match, defence, tier, weight, tags. */
export type RawOverride = [number, number, string, string, number, string[]];
export interface RawData {
  source: string;
  generatedAt: string;
  mods: RawMod[];
  pools: RawPool[];
  overrides: Record<string, RawOverride[]>;
  bones: Array<{ id: string; name: string; icon: string }>;
}

export interface Mod {
  index: number;
  id: string;
  domain: string;
  side: string;
  level: number;
  groups: string[];
  text: string;
  ranges: Array<[number, number]>;
  weights: Array<[string, number]>;
  tags: string[];
  family: Omen;
  key: string;
  words: Set<string>;
}

interface Override {
  exact: boolean;
  defence: string;
  tier: string;
  weight: number;
  tags: string[];
}

export const DEFENCE_TAGS = [
  'str_armour',
  'dex_armour',
  'int_armour',
  'str_dex_armour',
  'str_int_armour',
  'dex_int_armour',
  'str_dex_int_armour',
] as const;
const DEFENCE = new Set<string>(DEFENCE_TAGS);

const familyOf = (tags: string[]): Omen => {
  const t = new Set(tags.map((x) => x.toLowerCase()));
  if (t.has('amanamu_mod')) return 'amanamu';
  if (t.has('ulaman_mod')) return 'ulaman';
  if (t.has('kurgal_mod')) return 'kurgal';
  return 'none';
};

/** The desecration data with lookups built once. */
export class WosIndex {
  readonly mods: Mod[];
  readonly pools: RawPool[];
  readonly classes: string[];
  readonly source: string;
  private readonly overrides = new Map<string, Map<number, Override[]>>();
  private readonly baseToPools = new Map<string, number[]>();

  constructor(raw: RawData) {
    this.source = raw.source;
    this.mods = raw.mods.map(([id, domain, side, level, groups, text, ranges, weights, tags], index) => ({
      index,
      id,
      domain,
      side,
      level,
      groups,
      text,
      ranges,
      weights,
      tags,
      family: familyOf(tags),
      key: familyKey(text),
      words: meaningfulWords(text),
    }));
    this.pools = raw.pools;
    this.classes = [...new Set(raw.pools.map((p) => p.itemClass))].sort((a, b) => a.localeCompare(b));
    for (const [cls, list] of Object.entries(raw.overrides)) {
      const byMod = new Map<number, Override[]>();
      for (const [mod, exact, defence, tier, weight, tags] of list) {
        const arr = byMod.get(mod) ?? [];
        arr.push({ exact: exact === 1, defence, tier, weight, tags });
        byMod.set(mod, arr);
      }
      this.overrides.set(cls.toLowerCase(), byMod);
    }
    raw.pools.forEach((p, i) => {
      for (const b of p.bases) {
        const key = b.toLowerCase();
        this.baseToPools.set(key, [...(this.baseToPools.get(key) ?? []), i]);
      }
    });
  }

  /** The pools of a base id, with or without the "Metadata/Items/" prefix. */
  poolsOfBase(baseId: string): RawPool[] {
    const key = baseId.replace(/^Metadata\/Items\//i, '').toLowerCase();
    return (this.baseToPools.get(key) ?? []).map((i) => this.pools[i]!);
  }

  /** The override that sets the tier and weight of a mod on a class, best match first. */
  override(itemClass: string, mod: Mod, defence: string): Override | null {
    const list = this.overrides.get(itemClass.toLowerCase())?.get(mod.index);
    if (!list?.length) return null;
    const rank = (o: Override) =>
      (o.exact ? 4 : 0) + (defence && o.defence === defence ? 2 : 0) + (o.defence === '' ? 1 : 0);
    let best = list[0]!;
    for (const o of list) if (rank(o) > rank(best)) best = o;
    return best;
  }
}

/** A mod in the pool of an item, with the weight of its first matching spawn tag. */
export interface PoolEntry {
  mod: Mod;
  weight: number;
  itemClass: string;
}

/** The first spawn weight whose tag the pool has; 0 when none. */
export function spawnWeight(mod: Mod, tags: string[]): number {
  const have = new Set(tags.map((t) => t.toLowerCase()));
  for (const [tag, w] of mod.weights) if (have.has(tag.toLowerCase())) return w;
  return 0;
}

/** The pools that stand for an item: its base's pools, else those matching its defence with the fewest tags. */
export function selectPools(classPools: RawPool[], defence: string, basePools: RawPool[] = []): RawPool[] {
  if (!classPools.length) return [];
  const own = basePools.filter((p) => classPools.includes(p));
  if (own.length) return own;
  const fewest = (list: RawPool[]) => {
    const min = Math.min(...list.map((p) => p.tags.length));
    return list.filter((p) => p.tags.length === min);
  };
  if (!defence) return fewest(classPools);
  const exact = classPools.filter((p) => p.tags.includes(defence));
  if (exact.length) return fewest(exact);
  const generic = classPools.filter((p) => !p.tags.some((t) => DEFENCE.has(t)));
  return generic.length ? fewest(generic) : [];
}

export interface ItemKey {
  /** Pool classes; empty means every pool. */
  classes: string[];
  defence: string;
  baseId?: string | null;
  /** Every defence variant of the classes, for matching text when the defence is not known. */
  anyDefence?: boolean;
}

const poolsOfClasses = (ix: WosIndex, classes: string[]): RawPool[] => {
  const wanted = new Set(classes.map((c) => c.toLowerCase()));
  return wanted.size ? ix.pools.filter((p) => wanted.has(p.itemClass.toLowerCase())) : ix.pools;
};

/** Every mod that can roll on the item, once, with its highest weight among the chosen pools. */
export function buildPool(ix: WosIndex, item: ItemKey): PoolEntry[] {
  const classPools = poolsOfClasses(ix, item.classes);
  const pools =
    !item.classes.length || item.anyDefence
      ? classPools
      : selectPools(classPools, item.defence, item.baseId ? ix.poolsOfBase(item.baseId) : []);
  const out = new Map<string, PoolEntry>();
  for (const pool of pools) {
    const timeLost = pool.itemClass.toLowerCase().startsWith('time-lost');
    for (const i of pool.mods) {
      const mod = ix.mods[i]!;
      if (timeLost && mod.side !== 'prefix' && mod.side !== 'suffix') continue;
      const weight = spawnWeight(mod, pool.tags);
      const had = out.get(mod.id.toLowerCase());
      if (weight > 0 && (!had || weight > had.weight))
        out.set(mod.id.toLowerCase(), { mod, weight, itemClass: pool.itemClass });
    }
  }
  return [...out.values()];
}

/** The weight a mod rolls with: the community override when it has one, else its spawn weight. */
export function effectiveWeight(ix: WosIndex, e: PoolEntry, defence: string): number {
  const o = ix.override(e.itemClass, e.mod, defence);
  return o && o.weight > 0 ? o.weight : e.weight;
}

export interface Tier {
  label: string;
  /** Tiers in the mod's family on this item. */
  count: number;
}

/** Tier labels, overrides first, then by mod level within each family; without byClass a family spans every class and skips overrides. */
export function tierLabels(
  ix: WosIndex,
  pool: PoolEntry[],
  defence: string,
  byClass = true,
): Map<string, Tier> {
  const labels = new Map<string, string>();
  for (const e of byClass ? pool : []) {
    const o = ix.override(e.itemClass, e.mod, defence);
    if (o) labels.set(e.mod.id.toLowerCase(), o.tier);
  }
  const groups = new Map<string, Mod[]>();
  for (const e of pool) {
    const k = `${byClass ? e.itemClass : ''}|${e.mod.side}|${e.mod.key}`.toLowerCase();
    const list = groups.get(k) ?? [];
    if (!list.some((m) => m.id === e.mod.id)) list.push(e.mod);
    groups.set(k, list);
  }
  const out = new Map<string, Tier>();
  const size = (m: Mod) => m.ranges.reduce((s, [a, b]) => s + Math.abs(a) + Math.abs(b), 0);
  for (const list of groups.values()) {
    list.sort((a, b) => b.level - a.level || size(b) - size(a));
    list.forEach((m, i) => {
      const id = m.id.toLowerCase();
      if (!labels.has(id)) labels.set(id, `T${i + 1}`);
    });
    const most = Math.max(
      list.length,
      ...list.map((m) => tierNumber(labels.get(m.id.toLowerCase()) ?? '')).filter(Number.isFinite),
    );
    for (const m of list)
      out.set(m.id.toLowerCase(), { label: labels.get(m.id.toLowerCase())!, count: most });
  }
  return out;
}

const TAG_MAP: Record<string, string[]> = {
  resistance: ['Resistance'],
  life_flask: ['Flask'],
  flask: ['Flask'],
  power_charge: ['Charge'],
  frenzy_charge: ['Charge'],
  endurance_charge: ['Charge'],
  chaos_damage: ['Chaos', 'Damage'],
  caster_speed: ['Caster', 'Speed'],
  evasion: ['Evasion'],
  ailment: ['Ailment'],
  armour: ['Armour'],
  attack: ['Attack'],
  caster: ['Caster'],
  damage: ['Damage'],
  poison: ['Poison'],
  minion: ['Minion'],
  energy_shield: ['Energy Shield'],
  caster_damage: ['Caster', 'Damage'],
  minion_damage: ['Minion', 'Damage'],
  physical: ['Physical'],
  critical: ['Critical'],
  resource: ['Resource'],
  elemental: ['Elemental'],
  lightning: ['Lightning'],
  attribute: ['Attribute'],
  fire: ['Fire'],
  cold: ['Cold'],
  life: ['Life'],
  mana: ['Mana'],
  aura: ['Aura'],
  drop: ['Drop'],
  chaos: ['Chaos'],
  speed: ['Speed'],
  bleed: ['Bleed'],
  charm: ['Charm'],
  block: ['Block'],
  curse: ['Curse'],
  gem: ['Gem'],
  elemental_damage: ['Elemental', 'Damage'],
  chaos_resistance: ['Chaos', 'Resistance'],
  physical_damage: ['Physical', 'Damage'],
  caster_critical: ['Caster', 'Critical'],
  fire_resistance: ['Fire', 'Resistance'],
  cold_resistance: ['Cold', 'Resistance'],
  elemental_resistance: ['Elemental', 'Resistance'],
  lightning_resistance: ['Lightning', 'Resistance'],
};
const TAG_ORDER = [
  'Armour',
  'Evasion',
  'Energy Shield',
  'Gem',
  'Caster',
  'Attack',
  'Physical',
  'Elemental',
  'Fire',
  'Cold',
  'Lightning',
  'Chaos',
  'Damage',
  'Critical',
  'Speed',
  'Life',
  'Mana',
  'Resistance',
  'Attribute',
  'Ailment',
  'Bleed',
  'Poison',
  'Curse',
  'Minion',
  'Aura',
  'Charm',
  'Flask',
  'Block',
  'Charge',
  'Resource',
  'Drop',
];

/** Readable tag names of a mod from its own tags and the override's tags, in a fixed order. */
export function tagLabels(mod: Mod, extra: string[] = []): string[] {
  const have = new Set<string>();
  for (const t of [...mod.tags, ...extra]) for (const l of TAG_MAP[t.trim().toLowerCase()] ?? []) have.add(l);
  return TAG_ORDER.filter((l) => have.has(l));
}

export interface RevealOptions extends ItemKey {
  itemLevel: number | null;
  bone: Bone;
  omen: Omen;
  /** Mod groups the item already has; mods of these groups cannot be offered. */
  existingGroups?: string[];
}

export interface Candidates {
  list: CandidateView[];
  ordinaryTotal: number;
  exclusiveTotal: number;
  /** Set when the bone cannot be used on the item. */
  blocked: string | null;
}

const sideOf = (s: string): CandidateView['side'] => (s === 'prefix' || s === 'suffix' ? s : '');

/** Every mod a reveal can offer with its weight and its share within its own pool, ordinary or exclusive. */
export function revealCandidates(ix: WosIndex, o: RevealOptions): Candidates {
  if (o.bone === 'gnawed' && o.itemLevel !== null && o.itemLevel >= 65)
    return {
      list: [],
      ordinaryTotal: 0,
      exclusiveTotal: 0,
      blocked: 'A gnawed bone works only on items of item level 64 or lower.',
    };
  const pool = buildPool(ix, o);
  const level = o.itemLevel ?? (o.bone === 'gnawed' ? 64 : 100);
  const existing = new Set((o.existingGroups ?? []).map((g) => g.toLowerCase()));
  const tiers = tierLabels(ix, pool, o.defence);
  const rows = pool
    .filter((e) => e.mod.level <= level)
    .filter((e) => o.bone !== 'ancient' || e.mod.level >= 40)
    .filter((e) => !e.mod.groups.some((g) => existing.has(g.toLowerCase())))
    .filter((e) => e.mod.family === 'none' || o.omen === 'none' || e.mod.family === o.omen)
    .map((e) => {
      const exclusive = e.mod.domain.toLowerCase() === 'desecrated' || e.mod.family !== 'none';
      const w = effectiveWeight(ix, e, o.defence);
      return { e, exclusive, weight: w > 0 ? w : exclusive ? 1 : 0 };
    })
    .filter((r) => r.weight > 0);
  const ordinaryTotal = rows.filter((r) => !r.exclusive).reduce((s, r) => s + r.weight, 0);
  const exclusiveTotal = rows.filter((r) => r.exclusive).reduce((s, r) => s + r.weight, 0);
  const list: CandidateView[] = rows.map(({ e, exclusive, weight }) => {
    const total = exclusive ? exclusiveTotal : ordinaryTotal;
    const tier = tiers.get(e.mod.id.toLowerCase());
    const n = tier ? tierNumber(tier.label) : Number.POSITIVE_INFINITY;
    return {
      id: e.mod.id,
      text: displayText(e.mod.text),
      side: sideOf(e.mod.side),
      tier: Number.isFinite(n) ? n : null,
      level: e.mod.level,
      weight,
      share: total > 0 ? (100 * weight) / total : 0,
      exclusive,
      family: e.mod.family,
      tags: tagLabels(e.mod, ix.override(e.itemClass, e.mod, o.defence)?.tags),
    };
  });
  const keyOf = new Map(rows.map((r) => [r.e.mod.id, r.e.mod.key]));
  list.sort(
    (a, b) =>
      keyOf.get(a.id)!.localeCompare(keyOf.get(b.id)!) ||
      (a.tier ?? Infinity) - (b.tier ?? Infinity) ||
      b.level - a.level ||
      a.text.localeCompare(b.text),
  );
  return { list, ordinaryTotal, exclusiveTotal, blocked: null };
}

export interface Ranked {
  mod: Mod;
  score: number;
  fits: boolean;
  coverage: number;
  /** How far the read values lie outside the mod's ranges. */
  distance: number;
}

/** Sum over read values of the gap to the nearest stat range of the mod. */
function rangeDistance(values: number[], ranges: Array<[number, number]>): number {
  if (!ranges.length) return values.length ? Number.POSITIVE_INFINITY : 0;
  let total = 0;
  for (const v of values) {
    let best = Number.POSITIVE_INFINITY;
    for (const [a, b] of ranges) {
      const lo = Math.min(Math.abs(a), Math.abs(b));
      const hi = Math.max(Math.abs(a), Math.abs(b));
      best = Math.min(best, v < lo ? lo - v : v > hi ? v - hi : 0);
    }
    total += best;
  }
  return total;
}

/** Pool mods ranked against a read line: values that fit with shared words first, then score, coverage and mod level. */
export function rankMatches(read: string, mods: Mod[]): Ranked[] {
  if (!read.trim()) return [];
  const values = numbers(read);
  const words = meaningfulWords(read);
  return mods
    .map((mod) => {
      const coverage = wordCoverage(words, mod.words);
      const fits = valuesFit(values, mod.ranges, mod.text) && coverage >= STRONG_COVERAGE;
      let score = scoreChoice(read, mod.text, mod.ranges);
      if (fits) score = Math.max(score, 0.9 + Math.min(0.09, coverage * 0.09));
      // all words right but a misread value still names the mod, below any fitting match
      else if (coverage >= 0.8) score = Math.max(score, 0.45 + coverage * 0.25);
      return { mod, score, fits, coverage, distance: rangeDistance(values, mod.ranges) };
    })
    .filter((r) => r.coverage >= 0.24)
    .sort(
      (a, b) =>
        Number(b.fits) - Number(a.fits) ||
        b.score - a.score ||
        b.coverage - a.coverage ||
        a.distance - b.distance ||
        b.mod.level - a.mod.level,
    );
}

/** Word coverage at which fitting values settle the match. */
const STRONG_COVERAGE = 0.45;

/** The lowest score and word coverage a read line needs to count as its best mod. */
export const MATCH_MIN = 0.42;
export const COVERAGE_MIN = 0.34;

const accepted = (r: Ranked | undefined): r is Ranked =>
  !!r && r.score >= MATCH_MIN && r.coverage >= COVERAGE_MIN;

/** The mod groups an item has, from the mod lines read off its tooltip. */
export function existingGroups(ix: WosIndex, itemText: string, item: ItemKey): string[] {
  const pool = buildPool(ix, item);
  const out = new Set<string>();
  for (const line of usefulLines(itemText)) {
    let best: Mod | null = null;
    let bestScore = 0.68;
    for (const e of pool) {
      const s = scoreTextMatch(line, e.mod.text);
      if (s >= bestScore && (!best || s > bestScore)) {
        best = e.mod;
        bestScore = s;
      }
    }
    for (const g of best?.groups ?? []) out.add(g);
  }
  return [...out];
}

/** The pools of the classes that hold every offered mod. */
function poolsHolding(ix: WosIndex, classes: string[], offered: Mod[]): RawPool[] {
  const wanted = offered.map((m) => ix.mods.indexOf(m));
  return poolsOfClasses(ix, classes).filter((p) => wanted.every((i) => p.mods.includes(i)));
}

/** The defence of the class pool that holds every offered mod, or null when no single pool does. */
export function defenceOfOffered(ix: WosIndex, classes: string[], offered: Mod[]): string | null {
  if (!offered.length) return null;
  const fits = poolsHolding(ix, classes, offered);
  if (!fits.length) return null;
  const min = Math.min(...fits.map((p) => p.tags.length));
  const defences = new Set(
    fits.filter((p) => p.tags.length === min).map((p) => p.tags.find((t) => DEFENCE.has(t)) ?? ''),
  );
  return defences.size === 1 ? [...defences][0]! : null;
}

/** The pool text matching uses: every defence variant when neither the defence nor the base is known. */
const matchPool = (ix: WosIndex, o: ItemKey): PoolEntry[] =>
  buildPool(ix, { ...o, anyDefence: !o.defence && !o.baseId });

/** The mods the reads match in the item's pool, skipping reads that match nothing. */
export function offeredMods(ix: WosIndex, lines: string[], o: ItemKey): Mod[] {
  const mods = matchPool(ix, o).map((e) => e.mod);
  return lines.map((l) => rankMatches(l, mods)[0]).flatMap((r) => (accepted(r) ? [r.mod] : []));
}

/** The one item class whose pools hold every mod at least two reads match, or null when it is not one class. */
export function classOfOffered(ix: WosIndex, lines: string[]): string | null {
  const offered = offeredMods(ix, lines, { classes: [], defence: '' });
  if (offered.length < 2) return null;
  const classes = new Set(poolsHolding(ix, [], offered).map((p) => p.itemClass));
  return classes.size === 1 ? [...classes][0]! : null;
}

/** Each read choice matched to a pool mod, with its tier and, when the class is known, its weight and share. */
export function matchChoices(ix: WosIndex, lines: string[], o: RevealOptions): ChoiceView[] {
  const known = o.classes.length > 0;
  const pool = matchPool(ix, o);
  const tiers = tierLabels(ix, pool, o.defence, known);
  const mods = pool.map((e) => e.mod);
  const classOf = new Map(pool.map((e) => [e.mod.id, e.itemClass]));
  const matches = lines.map((read) => {
    const best = rankMatches(read, mods)[0];
    return accepted(best) ? best : null;
  });
  // the game offers these mods, so their groups are never treated as already on the item
  const offered = new Set(matches.flatMap((m) => m?.mod.groups ?? []).map((g) => g.toLowerCase()));
  const existing = (o.existingGroups ?? []).filter((g) => !offered.has(g.toLowerCase()));
  const cands = known ? revealCandidates(ix, { ...o, existingGroups: existing }) : null;
  const byId = new Map(cands?.list.map((c) => [c.id, c]) ?? []);
  return lines.map((read, i): ChoiceView => {
    const best = matches[i];
    if (!best)
      return {
        read,
        matched: false,
        text: '',
        side: '',
        tier: null,
        tiers: null,
        level: 0,
        weight: null,
        share: null,
        exclusive: false,
        family: 'none',
        tags: [],
        score: rankMatches(read, mods)[0]?.score ?? 0,
      };
    const mod = best.mod;
    const tier = tiers.get(mod.id.toLowerCase());
    const n = tier ? tierNumber(tier.label) : Number.POSITIVE_INFINITY;
    const cand = byId.get(mod.id);
    const cls = classOf.get(mod.id)!;
    return {
      read,
      matched: true,
      text: displayText(mod.text),
      side: sideOf(mod.side),
      tier: Number.isFinite(n) ? n : null,
      tiers: tier?.count ?? null,
      level: mod.level,
      weight: cand?.weight ?? null,
      share: cand?.share ?? null,
      exclusive: mod.domain.toLowerCase() === 'desecrated' || mod.family !== 'none',
      family: mod.family,
      tags: tagLabels(mod, ix.override(cls, mod, o.defence)?.tags),
      score: best.score,
    };
  });
}
