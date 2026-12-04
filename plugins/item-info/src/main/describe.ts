import {
  ModIndex,
  resolveItem,
  type BaseInfo,
  type GameData,
  type ModInfo,
  type StatMatch,
} from '@divbelt/data';
import type { UniqueDetail, UniqueModLine } from '@divbelt/economy';
import { ItemParseError, parseItem, stripMarkup, type Item, type ParsedMod } from '@divbelt/item-parser';
import type {
  BaseFacts,
  Fact,
  InfoResult,
  ModRow,
  SearchHit,
  TierRow,
  UniqueFacts,
  UniqueLine,
} from '../shared/types';
import { corruptionFacts, lowFirst, plainLines } from './corruption';

type Data = Pick<GameData, 'bases' | 'mods' | 'stats' | 'itemClasses' | 'uniques' | 'currencies'>;

/** A description plus the game art path the main side turns into a data URL. */
export interface Described {
  result: InfoResult;
  art: string | null;
}

export function emptyResult(id: number, state: InfoResult['state'] = 'loading'): InfoResult {
  return {
    id,
    state,
    error: null,
    source: 'item',
    name: null,
    baseType: '',
    rarity: 'normal',
    itemClass: null,
    itemLevel: null,
    corrupted: false,
    icon: null,
    base: null,
    mods: [],
    pool: [],
    unique: null,
    corruption: null,
  };
}

export const errorResult = (id: number, error: string): InfoResult => ({
  ...emptyResult(id, 'error'),
  error,
});

/** Describes copied item text: base facts, mod lines with tiers and rolls. */
export function describeText(text: string, id: number, data: Data): Described {
  let item: Item;
  try {
    item = parseItem(text);
  } catch (err) {
    return {
      result: errorResult(id, err instanceof ItemParseError ? 'That is not an item.' : String(err)),
      art: null,
    };
  }
  return describeItem(item, id, data);
}

export function describeItem(item: Item, id: number, data: Data): Described {
  const resolved = resolveItem(item, data);
  const base = resolved.base;
  const unique = item.rarity === 'unique' && item.name ? data.uniques.get(item.name) : undefined;
  const groups = groupStatIds(resolved.mods);
  const mods = resolved.mods.map(({ mod, match }) =>
    modRow(mod, match, base, data.mods, groups.get(mod.group ?? -1) ?? null, item.itemLevel ?? null),
  );
  return {
    result: {
      ...emptyResult(id, 'done'),
      source: 'item',
      name: item.name,
      baseType: base?.name ?? item.baseType,
      rarity: item.rarity,
      itemClass: item.itemClass || (base ? className(base.itemClass, data) : null),
      itemLevel: item.itemLevel ?? null,
      corrupted: item.corrupted,
      base: base ? baseFacts(base, data, item.requirements) : null,
      mods,
    },
    art: unique?.visual_identity?.dds_file ?? base?.icon ?? null,
  };
}

/** Describes a base by name, with every mod family it can roll. */
export function describeBase(name: string, id: number, data: Data): Described {
  const base = data.bases.get(name);
  if (!base) return { result: errorResult(id, `No base item is called "${name}".`), art: null };
  return {
    result: {
      ...emptyResult(id, 'done'),
      source: 'base',
      baseType: base.name,
      rarity: 'normal',
      itemClass: className(base.itemClass, data),
      base: baseFacts(base, data),
      pool: modPool(base, data.mods),
      corruption: corruptionFacts(base, false, data),
    },
    art: base.icon,
  };
}

/** Where the unique's lines come from, as the lookup found it. */
export type UniqueSource =
  { detail: UniqueDetail } | { detail: null; league: string | null; error: string | null };

/** Describes a unique by name: base, requirements, lines with value ranges, flavour text and corruption. */
export function describeUnique(name: string, id: number, data: Data, source: UniqueSource): Described {
  const u = data.uniques.get(name);
  const detail = source.detail;
  if (!u && !detail) return { result: errorResult(id, `No unique item is called "${name}".`), art: null };
  // the listed base first, then the unique's other bases when the game data lacks it
  const base = detail
    ? [detail.baseType, ...detail.otherBases].map((n) => data.bases.forUnique(n)).find((b) => !!b)
    : undefined;
  const cls = u?.item_class ?? '';
  return {
    result: {
      ...emptyResult(id, 'done'),
      source: 'unique',
      name: u?.name ?? detail!.name,
      baseType: detail?.baseType ?? '',
      rarity: 'unique',
      itemClass: className(base?.itemClass ?? cls, data),
      base: base ? uniqueBaseFacts(base, data, detail!, u) : null,
      unique: detail ? uniqueFacts(detail) : { lines: [], flavour: [], missing: missingText(source) },
      corruption: base ? corruptionFacts(base, true, data) : null,
    },
    art: u?.visual_identity?.dds_file ?? base?.icon ?? null,
  };
}

function missingText(source: UniqueSource): string {
  if (source.detail) return '';
  if (source.error)
    return `The unique's mods come from poe.ninja, which could not be reached: ${source.error}`;
  const where = source.league ? ` in ${source.league}` : '';
  return `poe.ninja lists no copy of this unique${where}, so its base and mods are not known.`;
}

const lines = (ms: UniqueModLine[], kind: UniqueLine['kind']): UniqueLine[] =>
  ms.flatMap((m) =>
    plainLines(m.text).map((text, i) => ({
      text: lowFirst(text),
      kind,
      optional: m.optional,
      continued: i > 0,
    })),
  );

/** The unique's lines in game order: implicits, granted skills, then explicits. */
export function uniqueFacts(d: UniqueDetail): UniqueFacts {
  return {
    lines: [
      ...lines(d.implicits, 'implicit'),
      ...lines(d.skills, 'skill').map((l) => (l.continued ? l : { ...l, text: `Grants Skill: ${l.text}` })),
      ...lines(d.explicits, 'explicit'),
    ],
    flavour: d.flavourText ? plainLines(d.flavourText) : [],
    missing: null,
  };
}

/** "Evasion Rating" as "Evasion rating", the label case the tool uses. */
const sentenceCase = (s: string): string => s.charAt(0) + s.slice(1).toLowerCase();

/** A "Label: value" line from poe.ninja, such as "[Armour]: (76-95)", as a fact. */
export function labelled(text: string): Fact | null {
  const m = /^([^:]+):\s*(.+)$/.exec(stripMarkup(text).trim());
  if (!m) return null;
  return { label: sentenceCase(m[1]!.trim()), value: m[2]!.trim().replace(/^\(([^()]+)\)$/, '$1') };
}

const REQ: Record<string, string> = {
  Str: 'Str',
  Strength: 'Str',
  Dex: 'Dex',
  Dexterity: 'Dex',
  Int: 'Int',
  Intelligence: 'Int',
};

/** "Level 65, 32 Str, 32 Dex, 32 Int" from poe.ninja requirement lines. */
export function requirementsText(reqs: string[]): string | null {
  const parts = reqs.flatMap((r) => {
    const f = labelled(r);
    if (!f) return [];
    if (f.label === 'Level') return [`Level ${f.value}`];
    return REQ[f.label] ? [`${f.value} ${REQ[f.label]}`] : [`${f.value} ${f.label}`];
  });
  return parts.length ? parts.join(', ') : null;
}

/** Base facts of a unique: its own properties, requirements and notes win over the base's. */
function uniqueBaseFacts(
  base: BaseInfo,
  data: Data,
  d: UniqueDetail,
  u: { inventory_width: number; inventory_height: number } | undefined,
): BaseFacts {
  const facts = baseFacts(base, data);
  const props = d.properties.map(labelled).filter((f): f is Fact => !!f);
  const notes: Fact[] = [];
  // a charm's effect shows with its properties, as in the game
  for (const e of d.utility)
    notes.push({ label: 'Effect', value: lowFirst(plainLines(e.text).join(', ')), wide: true });
  if (d.limitedTo !== null) notes.push({ label: 'Limited to', value: String(d.limitedTo) });
  if (d.radius) notes.push({ label: 'Radius', value: d.radius });
  if (d.otherBases.length) notes.push({ label: 'Also on', value: d.otherBases.join(', '), wide: true });
  return {
    ...facts,
    size: u ? `${u.inventory_width} x ${u.inventory_height}` : facts.size,
    requirements: requirementsText(d.requirements) ?? facts.requirements,
    properties: [...(props.length ? props : facts.properties), ...notes],
    // the unique's own lines include its implicits
    implicits: [],
  };
}

/** Bases and uniques whose name contains the query; names that start with it come first. */
export function searchNames(query: string, data: Data, limit = 40): SearchHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const hits: Array<SearchHit & { rank: number }> = [];
  const consider = (kind: SearchHit['kind'], name: string, cls: string) => {
    const i = name.toLowerCase().indexOf(q);
    if (i >= 0) hits.push({ kind, name, itemClass: className(cls, data), rank: i === 0 ? 0 : 1 });
  };
  for (const b of data.bases.all()) consider('base', b.name, b.itemClass);
  for (const u of data.uniques.values()) consider('unique', u.name, u.item_class);
  return hits
    .sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name) || a.kind.localeCompare(b.kind))
    .slice(0, limit)
    .map(({ kind, name, itemClass }) => ({ kind, name, itemClass }));
}

const className = (id: string, data: Data): string => data.itemClasses[id]?.name || id;

/** Base facts; the item's own requirements win over the base's, since mods can raise them. */
export function baseFacts(
  base: BaseInfo,
  data: Data,
  own?: { level?: number; str?: number; dex?: number; int?: number },
): BaseFacts {
  const r = own && Object.values(own).some((v) => v) ? own : base.requirements;
  const req = r
    ? [
        r.level ? `Level ${r.level}` : '',
        r.str ? `${r.str} Str` : '',
        r.dex ? `${r.dex} Dex` : '',
        r.int ? `${r.int} Int` : '',
      ].filter(Boolean)
    : [];
  const description = base.properties.description;
  return {
    itemClass: className(base.itemClass, data),
    dropLevel: base.dropLevel,
    size: `${base.width} x ${base.height}`,
    requirements: req.length ? req.join(', ') : null,
    properties: baseProperties(base.properties),
    implicits: base.implicits
      .map((id) => data.mods.get(id))
      .filter((m): m is ModInfo => !!m && !!m.text)
      .flatMap((m) => modText(m)),
    description: typeof description === 'string' && description ? description : null,
  };
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);

const minMax = (v: unknown): string | null => {
  const n = num(v);
  if (n !== null) return String(n);
  if (v && typeof v === 'object') {
    const lo = num((v as { min?: unknown }).min);
    const hi = num((v as { max?: unknown }).max);
    if (lo !== null && hi !== null) return lo === hi ? String(lo) : `${lo}-${hi}`;
  }
  return null;
};

const round = (n: number, digits = 2) => String(Number(n.toFixed(digits)));

/** Readable base properties from RePoE; keys it does not know stay hidden. */
export function baseProperties(p: Record<string, unknown>): Fact[] {
  const out: Fact[] = [];
  const add = (label: string, value: string | null) => {
    if (value !== null) out.push({ label, value });
  };
  add('Armour', minMax(p.armour));
  add('Evasion rating', minMax(p.evasion));
  add('Energy shield', minMax(p.energy_shield));
  const pmin = num(p.physical_damage_min);
  const pmax = num(p.physical_damage_max);
  if (pmin !== null && pmax !== null) add('Physical damage', `${pmin}-${pmax}`);
  const crit = num(p.critical_strike_chance);
  if (crit !== null) add('Critical hit chance', `${round(crit / 100)}%`);
  const time = num(p.attack_time);
  if (time) add('Attacks per second', round(1000 / time));
  const reload = num(p.reload_time);
  if (reload) add('Reload time', `${round(reload / 1000)} s`);
  const block = num(p.block);
  if (block !== null) add('Block chance', `${block}%`);
  const spirit = num(p.spirit);
  if (spirit !== null) add('Spirit', String(spirit));
  const life = num(p.life_per_use);
  if (life !== null) add('Recovers life', String(life));
  const mana = num(p.mana_per_use);
  if (mana !== null) add('Recovers mana', String(mana));
  const duration = num(p.duration);
  if (duration !== null) add('Duration', `${round(duration / 10)} s`);
  const perUse = num(p.charges_per_use);
  const maxCharges = num(p.charges_max);
  if (perUse !== null && maxCharges !== null) add('Charges', `${perUse} of ${maxCharges} per use`);
  const stack = num(p.stack_size);
  if (stack !== null) add('Stack size', String(stack));
  return out;
}

/** A RePoE mod's translated text, one entry per line. */
const modText = (m: Pick<ModInfo, 'text'>): string[] =>
  stripMarkup(m.text)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

/** Stat ids of every line of each hybrid group, so a hybrid mod's other stats count as fitting. */
function groupStatIds(mods: Array<{ mod: ParsedMod; match: StatMatch | null }>): Map<number, Set<string>> {
  const out = new Map<number, Set<string>>();
  for (const { mod, match } of mods) {
    if (mod.group === undefined || !match) continue;
    const set = out.get(mod.group) ?? new Set<string>();
    for (const id of match.candidate.statIds) set.add(id);
    out.set(mod.group, set);
  }
  return out;
}

const fmtRange = (lo: number, hi: number): string =>
  lo === hi ? String(lo) : lo < 0 || hi < 0 ? `${lo} to ${hi}` : `${lo}-${hi}`;

const joinRanges = (ranges: Array<[number, number]>): string =>
  ranges.map(([lo, hi]) => fmtRange(lo, hi)).join(ranges.length === 2 ? ' to ' : ' / ');

/** Ranges of a RePoE mod for a line's stats, as the line shows them. */
function shownRanges(mod: ModInfo, match: StatMatch): Array<[number, number]> | null {
  const out: Array<[number, number]> = [];
  match.candidate.statIds.forEach((id, i) => {
    const s = mod.stats.find((x) => x.id === id);
    if (!s || i >= match.values.length) return;
    const pair: [number, number] = match.candidate.negate[i] ? [-s.max, -s.min] : [s.min, s.max];
    out.push(pair[0] <= pair[1] ? pair : [pair[1], pair[0]]);
  });
  return out.length ? out : null;
}

/** Share of the range reached, averaged over values; null when the counts differ. */
export function rollShare(values: number[], ranges: Array<[number, number]> | null): number | null {
  if (!ranges || !ranges.length || ranges.length !== values.length) return null;
  let sum = 0;
  ranges.forEach(([a, b], i) => {
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const v = values[i]!;
    sum += hi === lo ? 1 : Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  });
  return sum / ranges.length;
}

const sameRanges = (a: Array<[number, number]>, b: Array<[number, number]>) =>
  a.length === b.length &&
  a.every(([lo, hi], i) => Math.min(lo, hi) === b[i]![0] && Math.max(lo, hi) === b[i]![1]);

const inRanges = (values: number[], r: Array<[number, number]>) =>
  r.length === values.length && r.every(([lo, hi], i) => values[i]! >= lo && values[i]! <= hi);

const statSet = (m: ModInfo) =>
  m.stats
    .map((s) => s.id)
    .sort()
    .join();

/** The mod line with its tier, roll range, roll share and the family's tiers on this base. */
export function modRow(
  mod: ParsedMod,
  match: StatMatch | null,
  base: BaseInfo | null,
  mods: ModIndex,
  groupIds: Set<string> | null,
  itemLevel: number | null,
): ModRow {
  const row: ModRow = {
    text: mod.text,
    kind: mod.kind,
    affix: mod.affix?.type ?? null,
    name: mod.affix?.name ?? null,
    tier: mod.affix?.tier ?? null,
    range: mod.ranges ? joinRanges(mod.ranges) : null,
    share: rollShare(mod.values, mod.ranges ?? null),
    tiers: [],
    group: mod.group ?? null,
  };
  if (!match || !base) return row;
  const lineIds = new Set(match.candidate.statIds);
  const allowed = groupIds ?? lineIds;
  // a line of a hybrid affix only fits mods that also carry a stat of another line
  const hybrid = [...allowed].some((id) => !lineIds.has(id));
  const fits = (m: ModInfo) =>
    m.stats.some((s) => lineIds.has(s.id)) &&
    m.stats.every((s) => allowed.has(s.id)) &&
    (!hybrid || m.stats.some((s) => !lineIds.has(s.id)));

  if (mod.kind === 'implicit') {
    const imp = base.implicits.map((i) => mods.get(i)).find((m): m is ModInfo => !!m && fits(m));
    const r = imp ? shownRanges(imp, match) : null;
    if (r && !mod.ranges) {
      row.range = joinRanges(r);
      row.share = rollShare(mod.values, r);
    }
    return row;
  }
  if (
    mod.kind !== 'explicit' &&
    mod.kind !== 'fractured' &&
    mod.kind !== 'desecrated' &&
    mod.kind !== 'crafted'
  )
    return row;

  const gens = row.affix ? [row.affix] : ['prefix', 'suffix'];
  const pool = mods
    .all()
    .filter((m) => gens.includes(m.generation) && fits(m) && ModIndex.weightFor(m, base.tags) > 0);
  if (!pool.length) return row;

  let best: ModInfo | null = null;
  let bestScore = 0;
  for (const m of pool) {
    const r = shownRanges(m, match);
    let score = 0;
    if (row.name && m.name === row.name) score += 4;
    if (r && mod.ranges && sameRanges(mod.ranges, r)) score += 4;
    if (r && inRanges(mod.values, r)) score += 2;
    if (
      score > bestScore ||
      (score === bestScore && best && score > 0 && m.requiredLevel > best.requiredLevel)
    ) {
      best = m;
      bestScore = score;
    }
  }
  const family = best ?? (new Set(pool.map((m) => m.type)).size === 1 ? pool[0]! : null);
  if (!family) return row;

  const key = statSet(family);
  const tiers = pool
    .filter((m) => m.type === family.type && m.generation === family.generation && statSet(m) === key)
    .sort((a, b) => b.requiredLevel - a.requiredLevel || (b.stats[0]?.max ?? 0) - (a.stats[0]?.max ?? 0));
  row.affix ??= family.generation as 'prefix' | 'suffix';
  row.tiers = tiers.map((m, i) => ({
    tier: i + 1,
    name: m.name,
    level: m.requiredLevel,
    range: joinRanges(shownRanges(m, match) ?? []),
    current: m === best,
    reachable: itemLevel === null ? null : m.requiredLevel <= itemLevel,
  }));
  if (best) {
    const index = tiers.indexOf(best);
    row.tier ??= index >= 0 ? index + 1 : null;
    row.name ??= best.name || null;
    if (!mod.ranges) {
      const r = shownRanges(best, match);
      row.range = r ? joinRanges(r) : null;
      row.share = rollShare(mod.values, r);
    }
  }
  return row;
}

/** Every prefix and suffix family the base can roll, best tier first in each. */
export function modPool(base: BaseInfo, mods: ModIndex): ModRow[] {
  const families = new Map<string, ModInfo[]>();
  for (const m of mods.all()) {
    if (m.generation !== 'prefix' && m.generation !== 'suffix') continue;
    if (m.essenceOnly || ModIndex.weightFor(m, base.tags) <= 0) continue;
    const key = `${m.generation}|${m.type}|${statSet(m)}`;
    const list = families.get(key) ?? [];
    list.push(m);
    families.set(key, list);
  }
  const rows: ModRow[] = [];
  for (const list of families.values()) {
    list.sort((a, b) => b.requiredLevel - a.requiredLevel || (b.stats[0]?.max ?? 0) - (a.stats[0]?.max ?? 0));
    const top = list[0]!;
    rows.push({
      text: modText(top).join(', ') || top.name,
      kind: 'explicit',
      affix: top.generation as 'prefix' | 'suffix',
      name: null,
      tier: null,
      range: null,
      share: null,
      group: null,
      tiers: list.map((m, i): TierRow => ({
        tier: i + 1,
        name: m.name,
        level: m.requiredLevel,
        range: joinRanges(m.stats.map((s): [number, number] => [s.min, s.max])),
        current: false,
        reachable: null,
      })),
    });
  }
  return rows.sort((a, b) =>
    a.affix === b.affix ? a.text.localeCompare(b.text) : a.affix === 'prefix' ? -1 : 1,
  );
}
