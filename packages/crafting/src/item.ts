import { ItemParseError, parseItem, type Item, type ParsedMod } from '@divbelt/item-parser';
import type { CraftData } from './data';
import { AFFIX_LIMIT, sideCount } from './effect';
import { rangeText, renderLines, templateKey } from './text';
import type { Affix, CraftBase, CraftMod, CraftRarity, ItemMod, ItemState } from './types';

/** A normal item of the base at the item level. */
export function newItem(base: CraftBase, itemLevel: number): ItemState {
  return {
    base: base.name,
    itemLevel: clampLevel(itemLevel),
    rarity: 'normal',
    mods: [],
    corrupted: false,
    quality: 0,
  };
}

export const clampLevel = (n: number): number => Math.min(100, Math.max(1, Math.round(n) || 1));

export interface FromTextResult {
  state: ItemState | null;
  /** Item name for display, such as a rare's name. */
  name: string | null;
  /** Mod lines that matched no mod of the base. */
  unmatched: string[];
  error: string | null;
}

const RARITIES: readonly CraftRarity[] = ['normal', 'magic', 'rare', 'unique'];

/** Reads item text copied from the game into an item state; lines it cannot match are listed. */
export function fromText(data: CraftData, text: string): FromTextResult {
  let item: Item;
  try {
    item = parseItem(text);
  } catch (err) {
    return {
      state: null,
      name: null,
      unmatched: [],
      error: err instanceof ItemParseError ? 'That is not item text.' : String(err),
    };
  }
  return fromItem(data, item);
}

/** Builds an item state from a parsed item. */
export function fromItem(data: CraftData, item: Item): FromTextResult {
  const fail = (error: string): FromTextResult => ({ state: null, name: item.name, unmatched: [], error });
  if (!RARITIES.includes(item.rarity as CraftRarity)) return fail('Only equipment can be crafted.');
  const base =
    data.base(item.baseType) ?? (item.rarity === 'magic' ? magicBase(data, item.baseType) : undefined);
  if (!base) return fail(`"${item.baseType}" is not a base the crafting tool knows.`);
  if (item.unidentified) return fail('Identify the item first.');
  const lines = item.mods.filter(
    (m) => m.kind === 'explicit' || m.kind === 'fractured' || m.kind === 'desecrated' || m.kind === 'crafted',
  );
  const { mods, unmatched } = matchMods(data, base, lines);
  return {
    state: {
      base: base.name,
      itemLevel: clampLevel(item.itemLevel ?? base.dropLevel),
      rarity: item.rarity as CraftRarity,
      mods,
      corrupted: item.corrupted,
      quality: item.properties.quality ?? 0,
    },
    name: item.name,
    unmatched: unmatched.map((l) => l.text),
    error: null,
  };
}

function magicBase(data: CraftData, fullName: string): CraftBase | undefined {
  const names = data.bases().sort((a, b) => b.name.length - a.name.length);
  return names.find((b) => {
    const i = fullName.indexOf(b.name);
    if (i < 0) return false;
    const before = fullName[i - 1];
    const after = fullName[i + b.name.length];
    return (before === undefined || before === ' ') && (after === undefined || after === ' ');
  });
}

const inSlots = (mod: CraftMod, values: number[]): boolean => {
  const slots = mod.lines.flatMap((l) => l.slots);
  return slots.length === values.length && slots.every((s, i) => values[i]! >= s.min && values[i]! <= s.max);
};

/**
 * Matches parsed lines to mods of the base: hybrid mods first, then single lines; a tier whose ranges hold the
 * values wins, then the affix name the advanced copy shows.
 */
export function matchMods(
  data: CraftData,
  base: CraftBase,
  lines: ParsedMod[],
): { mods: ItemMod[]; unmatched: ParsedMod[] } {
  const pool = [...data.pool(base, 'item'), ...data.pool(base, 'desecrated')].sort(
    (a, b) => b.lines.length - a.lines.length,
  );
  const used = new Set<number>();
  const mods: ItemMod[] = [];
  const keyOf = (l: ParsedMod) => templateKey(l.template);
  for (const size of [...new Set(pool.map((m) => m.lines.length))]) {
    const sized = pool.filter((m) => m.lines.length === size);
    for (let i = 0; i < lines.length; i++) {
      if (used.has(i)) continue;
      let best: { mod: CraftMod; idx: number[]; score: number } | null = null;
      for (const mod of sized) {
        const idx = claim(mod, lines, i, used, keyOf);
        if (!idx) continue;
        const parts = idx.map((j) => lines[j]!);
        const values = parts.flatMap((p) => p.values);
        const affix = parts[0]!.affix;
        if (affix && affix.type !== mod.affix) continue;
        const isDesecrated = parts.some((p) => p.kind === 'desecrated');
        if (mod.domain === 'desecrated' && !isDesecrated) continue;
        let score = 0;
        if (inSlots(mod, values)) score += 4;
        if (affix?.name && affix.name === mod.name) score += 2;
        if (!best || score > best.score || (score === best.score && mod.level > best.mod.level))
          best = { mod, idx, score };
      }
      if (!best) continue;
      for (const j of best.idx) used.add(j);
      const parts = best.idx.map((j) => lines[j]!);
      mods.push({
        modId: best.mod.id,
        affix: best.mod.affix,
        values: parts.flatMap((p) => p.values),
        ...(parts.some((p) => p.kind === 'fractured') ? { fractured: true } : {}),
        ...(parts.some((p) => p.kind === 'desecrated') ? { desecrated: true } : {}),
      });
    }
  }
  return { mods, unmatched: lines.filter((_l, i) => !used.has(i)) };
}

/** Line indices that carry every line of the mod, starting with line i; hybrid lines share an advanced group. */
function claim(
  mod: CraftMod,
  lines: ParsedMod[],
  i: number,
  used: Set<number>,
  keyOf: (l: ParsedMod) => string,
): number[] | null {
  const first = lines[i]!;
  if (keyOf(first) !== templateKey(mod.lines[0]!.template)) return null;
  const idx = [i];
  for (const ml of mod.lines.slice(1)) {
    const key = templateKey(ml.template);
    const j = lines.findIndex(
      (l, k) =>
        !used.has(k) &&
        !idx.includes(k) &&
        keyOf(l) === key &&
        (first.group === undefined || l.group === first.group),
    );
    if (j < 0) return null;
    idx.push(j);
  }
  return idx;
}

/** One mod line as the UI shows it. */
export interface ModView {
  index: number;
  modId: string | null;
  affix: Affix;
  /** The lines with rolled values. */
  lines: string[];
  /** The roll ranges, such as "6-10". */
  range: string;
  name: string;
  level: number | null;
  tier: number | null;
  tierCount: number | null;
  fractured: boolean;
  desecrated: boolean;
  hidden: boolean;
  family: string | null;
}

export interface ItemView {
  base: string;
  itemClass: string;
  icon: string | null;
  itemLevel: number;
  rarity: CraftRarity;
  corrupted: boolean;
  quality: number;
  mods: ModView[];
  prefixes: { used: number; max: number };
  suffixes: { used: number; max: number };
}

/** The item with rendered mod lines, tiers and slot counts. */
export function viewItem(data: CraftData, state: ItemState): ItemView | null {
  const base = data.base(state.base);
  if (!base) return null;
  const mods = state.mods.map((m, index): ModView => {
    const mod = m.modId ? data.mod(m.modId) : undefined;
    const tier = mod ? data.tier(mod.id, base) : null;
    return {
      index,
      modId: m.modId,
      affix: m.affix,
      lines: mod ? renderLines(mod.lines, m.values) : [`Unrevealed desecrated ${m.affix}`],
      range: mod ? rangeText(mod.lines) : '',
      name: mod?.name ?? '',
      level: mod?.level ?? null,
      tier: tier?.tier ?? null,
      tierCount: tier?.count ?? null,
      fractured: !!m.fractured,
      desecrated: !!m.desecrated,
      hidden: !!m.hidden,
      family: mod?.family ?? null,
    };
  });
  const order = (v: ModView) => (v.affix === 'prefix' ? 0 : 1);
  mods.sort((a, b) => order(a) - order(b) || a.index - b.index);
  const max = AFFIX_LIMIT[state.rarity];
  return {
    base: base.name,
    itemClass: base.itemClass,
    icon: base.icon,
    itemLevel: state.itemLevel,
    rarity: state.rarity,
    corrupted: state.corrupted,
    quality: state.quality,
    mods,
    prefixes: { used: sideCount(state.mods, 'prefix'), max },
    suffixes: { used: sideCount(state.mods, 'suffix'), max },
  };
}

/** Plain text of a mod with its ranges, for lists of possible outcomes. */
export const modLabel = (mod: CraftMod): string => mod.lines.map((l) => l.text).join(', ') || mod.name;
