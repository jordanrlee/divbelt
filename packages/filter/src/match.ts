import type { Block, FilterDoc, Rule } from './parse';

export interface ItemFacts {
  class: string;
  baseType: string;
  rarity: 'Normal' | 'Magic' | 'Rare' | 'Unique';
  itemLevel?: number;
  areaLevel?: number;
  dropLevel?: number;
  quality?: number;
  sockets?: number;
  stackSize?: number;
  waystoneTier?: number;
  gemLevel?: number;
  width?: number;
  height?: number;
  unidentifiedItemTier?: number;
  corrupted?: boolean;
  identified?: boolean;
  mirrored?: boolean;
  fractured?: boolean;
  anyEnchantment?: boolean;
  explicitMods?: string[];
}

export interface MatchResult {
  /** Blocks that applied, in order; the last one decides visibility. */
  blocks: Block[];
  /** Conditions the item facts could not answer; like the game, they count as not met. */
  unknown: string[];
}

const RARITY = ['Normal', 'Magic', 'Rare', 'Unique'];

const NUMERIC: Record<string, keyof ItemFacts> = {
  ItemLevel: 'itemLevel',
  AreaLevel: 'areaLevel',
  DropLevel: 'dropLevel',
  Quality: 'quality',
  Sockets: 'sockets',
  StackSize: 'stackSize',
  WaystoneTier: 'waystoneTier',
  MapTier: 'waystoneTier',
  GemLevel: 'gemLevel',
  Width: 'width',
  Height: 'height',
  UnidentifiedItemTier: 'unidentifiedItemTier',
};

const BOOLEAN: Record<string, keyof ItemFacts> = {
  Corrupted: 'corrupted',
  Identified: 'identified',
  Mirrored: 'mirrored',
  FracturedItem: 'fractured',
  AnyEnchantment: 'anyEnchantment',
};

function compare(op: string | null, a: number, b: number): boolean {
  switch (op ?? '=') {
    case '<':
      return a < b;
    case '<=':
      return a <= b;
    case '>':
      return a > b;
    case '>=':
      return a >= b;
    case '!=':
    case '!':
      return a !== b;
    default:
      return a === b;
  }
}

function names(rule: Rule, value: string): boolean {
  const exact = rule.operator === '==';
  const hit = rule.values.some((v) => (exact ? value === v : value.includes(v)));
  return rule.operator === '!=' || rule.operator === '!' ? !hit : hit;
}

/** Tests one condition; null when the item facts cannot answer it. */
export function testCondition(rule: Rule, item: ItemFacts): boolean | null {
  if (rule.keyword === 'BaseType') return names(rule, item.baseType);
  if (rule.keyword === 'Class') return names(rule, item.class);
  if (rule.keyword === 'Rarity') {
    const have = RARITY.indexOf(item.rarity);
    if (!rule.operator || rule.operator === '=' || rule.operator === '==')
      return rule.values.some((v) => RARITY.indexOf(v) === have);
    return rule.values.some((v) => compare(rule.operator, have, RARITY.indexOf(v)));
  }
  if (rule.keyword === 'HasExplicitMod') {
    if (!item.explicitMods) return null;
    const counted = /^\d+$/.test(rule.values[0] ?? '') && rule.operator === '>=';
    const count = counted ? Number(rule.values[0]) : 1;
    const wanted = counted ? rule.values.slice(1) : rule.values;
    const hits = item.explicitMods.filter((m) => wanted.some((v) => m.includes(v))).length;
    return hits >= count;
  }
  const num = NUMERIC[rule.keyword];
  if (num) {
    const have = item[num];
    if (typeof have !== 'number') return null;
    return rule.values.some((v) => compare(rule.operator, have, Number(v)));
  }
  const bool = BOOLEAN[rule.keyword];
  if (bool) {
    const have = item[bool];
    if (typeof have !== 'boolean') return null;
    return have === /^true$/i.test(rule.values[0] ?? 'True');
  }
  return null;
}

/** Runs an item through the filter like the game does: the first match wins unless it says Continue. */
export function matchItem(doc: FilterDoc, item: ItemFacts): MatchResult {
  const blocks: Block[] = [];
  const unknown = new Set<string>();
  for (const b of doc.blocks) {
    let ok = true;
    for (const c of b.conditions) {
      const r = testCondition(c, item);
      if (r === null) unknown.add(c.keyword);
      if (!r) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    blocks.push(b);
    if (!b.continues) break;
  }
  return { blocks, unknown: [...unknown] };
}

/** The style an item gets: actions of every matched block, later blocks overriding earlier ones. */
export function styleOf(result: MatchResult): Record<string, string[]> {
  const style: Record<string, string[]> = {};
  for (const b of result.blocks) for (const a of b.actions) style[a.keyword] = a.values;
  return style;
}
