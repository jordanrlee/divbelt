import type { CraftData } from './data';
import { sideCount, takenGroups } from './effect';
import type { Affix, CraftBase, CraftMod, ItemMod, Target } from './types';

/** A mod that may roll, with its weight and the target bits it sets. */
export interface Entry {
  mod: CraftMod;
  weight: number;
  bits: number;
}

/** "item" is the pool of orbs and essences; "reveal" adds the desecrated mods a reveal may offer. */
export type PoolKind = 'item' | 'reveal';

/**
 * Mods that can roll on the base at the item level, with mod level at least minLevel. For orbs, a family with no
 * tier at minLevel keeps its best tier that the item level allows; a reveal drops such a family.
 */
export function poolEntries(
  data: CraftData,
  base: CraftBase,
  itemLevel: number,
  minLevel: number,
  kind: PoolKind,
  bitsOf: (mod: CraftMod) => number = () => 0,
): Entry[] {
  const mods =
    kind === 'item'
      ? data.pool(base, 'item')
      : [...data.pool(base, 'item'), ...data.pool(base, 'desecrated')];
  let open = mods.filter((m) => m.level <= itemLevel);
  if (minLevel > 0 && kind === 'reveal') open = open.filter((m) => m.level >= minLevel);
  else if (minLevel > 0) {
    const best = new Map<string, number>();
    for (const m of open) best.set(m.family, Math.max(best.get(m.family) ?? 0, m.level));
    open = open.filter((m) => m.level >= Math.min(minLevel, best.get(m.family)!));
  }
  return open
    .map((mod) => ({ mod, weight: data.weight(mod, base), bits: bitsOf(mod) }))
    .filter((e) => e.weight > 0);
}

/** Bit i is set when the mod meets target i. */
export const targetBits =
  (targets: readonly Target[]) =>
  (mod: CraftMod): number =>
    targets.reduce(
      (acc, t, i) => (mod.family === t.family && mod.level >= t.minLevel ? acc | (1 << i) : acc),
      0,
    );

/** The target bits an item already meets. */
export function maskOf(data: CraftData, mods: readonly ItemMod[], targets: readonly Target[]): number {
  const bits = targetBits(targets);
  let mask = 0;
  for (const m of mods) {
    const mod = m.modId ? data.mod(m.modId) : undefined;
    if (mod) mask |= bits(mod);
  }
  return mask;
}

/** One branch of an exact draw: the groups taken, mods per side, target bits and its chance. */
export interface Node {
  groups: string[];
  prefix: number;
  suffix: number;
  mask: number;
  p: number;
}

/** A part of a pick: the mods it draws from and its share of the pick. */
export interface PickPart {
  share: number;
  filter: (e: Entry) => boolean;
}

export interface PickSpec {
  sides: readonly Affix[];
  /** Limits this pick to some mods, such as the mods of one lord. */
  filter?: (e: Entry) => boolean;
  /**
   * Sub-pools tried in order: the pick uses the first one with an eligible mod. Inside it, each part with an
   * eligible mod draws by weight with its share of the chance; empty parts pass their share on.
   */
  pools?: PickPart[][];
}

/** The parts a pick draws from, with shares that add up to 1; empty when nothing is eligible. */
export function splitPick<T>(
  spec: PickSpec,
  can: readonly T[],
  entry: (t: T) => Entry,
): Array<{ share: number; list: T[] }> {
  if (!spec.pools) return can.length ? [{ share: 1, list: [...can] }] : [];
  for (const tier of spec.pools) {
    const parts = tier
      .map((part) => ({ share: part.share, list: can.filter((t) => part.filter(entry(t))) }))
      .filter((part) => part.list.length && part.share > 0);
    const sum = parts.reduce((a, part) => a + part.share, 0);
    if (parts.length) return parts.map((part) => ({ share: part.share / sum, list: part.list }));
  }
  return [];
}

export function startNode(data: CraftData, mods: readonly ItemMod[], mask: number, p: number): Node {
  return {
    groups: [...takenGroups(data, mods)].sort(),
    prefix: sideCount(mods, 'prefix'),
    suffix: sideCount(mods, 'suffix'),
    mask,
    p,
  };
}

/** Mods a node may draw next: a side with room, a free group, and the pick's filter. */
export function eligible(entries: readonly Entry[], node: Node, spec: PickSpec, limit: number): Entry[] {
  const taken = new Set(node.groups);
  const sides = spec.sides.filter((s) => node[s] < limit);
  return entries.filter(
    (e) =>
      sides.includes(e.mod.affix) &&
      (!spec.filter || spec.filter(e)) &&
      !e.mod.groups.some((g) => taken.has(g)),
  );
}

/** Totals an exact draw adds up while it runs. */
export interface DrawTotals {
  /** Chance that each mod is drawn. */
  marginals: Map<string, number>;
  sides: Record<Affix, number>;
}

export const emptyTotals = (): DrawTotals => ({ marginals: new Map(), sides: { prefix: 0, suffix: 0 } });

/**
 * Draws the picks in order with chance share * weight / total weight of the part, merging branches that share groups, side counts
 * and target bits. A pick with nothing eligible leaves its branch as it is. Returned nodes carry only target bits.
 */
export function drawExact(
  entries: readonly Entry[],
  start: readonly Node[],
  picks: readonly PickSpec[],
  limit: number,
  totals: DrawTotals,
): Node[] {
  // groups become small integers so a branch can test them with a flag array
  const ids = new Map<string, number>();
  const idOf = (g: string) => {
    let i = ids.get(g);
    if (i === undefined) ids.set(g, (i = ids.size));
    return i;
  };
  const items = entries.map((e) => ({ e, gs: e.mod.groups.map(idOf) }));
  interface Inner {
    taken: number[];
    prefix: number;
    suffix: number;
    mask: number;
    p: number;
  }
  let nodes: Inner[] = start.map((n) => ({
    taken: n.groups.map(idOf).sort((a, b) => a - b),
    prefix: n.prefix,
    suffix: n.suffix,
    mask: n.mask,
    p: n.p,
  }));
  const names = () => {
    const out: string[] = [];
    for (const [g, i] of ids) out[i] = g;
    return out;
  };
  picks.forEach((spec, k) => {
    // after the last pick only the target bits matter, so branches merge on them alone
    const last = k === picks.length - 1;
    const next = new Map<string, Inner>();
    const put = (n: Inner) => {
      if (last) n = { taken: [], prefix: 0, suffix: 0, mask: n.mask, p: n.p };
      const key = `${n.taken.join(',')}|${n.prefix}|${n.suffix}|${n.mask}`;
      const have = next.get(key);
      if (have) have.p += n.p;
      else next.set(key, n);
    };
    for (const node of nodes) {
      const flag = new Uint8Array(ids.size);
      for (const g of node.taken) flag[g] = 1;
      const room = { prefix: node.prefix < limit, suffix: node.suffix < limit };
      const can = items.filter(
        ({ e, gs }) =>
          room[e.mod.affix] &&
          spec.sides.includes(e.mod.affix) &&
          (!spec.filter || spec.filter(e)) &&
          !gs.some((g) => flag[g]),
      );
      const parts = splitPick(spec, can, (c) => c.e);
      if (!parts.length) {
        put({ ...node });
        continue;
      }
      for (const part of parts) {
        let total = 0;
        for (const c of part.list) total += c.e.weight;
        for (const { e, gs } of part.list) {
          const q = (node.p * part.share * e.weight) / total;
          totals.marginals.set(e.mod.id, (totals.marginals.get(e.mod.id) ?? 0) + q);
          totals.sides[e.mod.affix] += q;
          put({
            taken: [...node.taken, ...gs].sort((a, b) => a - b),
            prefix: node.prefix + (e.mod.affix === 'prefix' ? 1 : 0),
            suffix: node.suffix + (e.mod.affix === 'suffix' ? 1 : 0),
            mask: node.mask | e.bits,
            p: q,
          });
        }
      }
    }
    nodes = [...next.values()];
  });
  const name = names();
  return nodes.map((n) => ({
    groups: n.taken.map((i) => name[i]!).sort(),
    prefix: n.prefix,
    suffix: n.suffix,
    mask: n.mask,
    p: n.p,
  }));
}
