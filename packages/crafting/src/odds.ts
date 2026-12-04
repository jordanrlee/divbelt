import type { CraftData } from './data';
import { estimateNote } from './catalog';
import { AFFIX_LIMIT, fits, fracturable, removable, resolveEffect, type Effect } from './effect';
import {
  drawExact,
  eligible,
  emptyTotals,
  maskOf,
  poolEntries,
  startNode,
  targetBits,
  type Entry,
  type PickSpec,
} from './pool';
import {
  AFFIXES,
  type ActionInput,
  type Affix,
  type CraftBase,
  type ItemMod,
  type ItemState,
  type Lord,
  type Odds,
  type Target,
} from './types';

const NO_ODDS = (action: string): Odds => ({
  action,
  allowed: false,
  reasons: [],
  adds: [],
  removes: [],
  sides: { prefix: 0, suffix: 0 },
  fractures: [],
  offers: [],
  rerolls: false,
  target: null,
  notes: [],
  estimate: false,
});

/** Every way to take k items out of a list, each way equally likely. */
export function combinations<T>(items: readonly T[], k: number): T[][] {
  if (k === 0) return [[]];
  const out: T[][] = [];
  items.forEach((x, i) => {
    for (const rest of combinations(items.slice(i + 1), k - 1)) out.push([x, ...rest]);
  });
  return out;
}

/** Total reveal-pool weight per side that a new desecrated mod could take. */
export function desecrateSideWeights(
  data: CraftData,
  base: CraftBase,
  state: ItemState,
  effect: Effect,
): Record<Affix, number> {
  const d = effect.desecrate!;
  const entries = poolEntries(data, base, state.itemLevel, d.hidden.minLevel, 'reveal');
  const node = startNode(data, state.mods, 0, 1);
  const out: Record<Affix, number> = { prefix: 0, suffix: 0 };
  for (const s of d.side ? [d.side] : AFFIXES)
    out[s] = eligible(entries, node, { sides: [s] }, AFFIX_LIMIT[state.rarity]).reduce(
      (a, e) => a + e.weight,
      0,
    );
  return out;
}

/** Chance that a later reveal option comes from the desecrated pool when both pools have mods. */
export const REVEAL_DESECRATED_SHARE = 1 / 6;

const desecratedOnly = (e: Entry) => e.mod.domain === 'desecrated';
const ordinary = (e: Entry) => e.mod.domain !== 'desecrated';

/**
 * The picks of a reveal: three options of the hidden mod's side. The first comes from the desecrated pool (from
 * one lord when an omen asks); the others come from it with a share of 1/6, else from the base pool.
 */
export const revealPicks = (side: Affix, lord: Lord | null): PickSpec[] => {
  const later: PickSpec = {
    sides: [side],
    pools: [
      [
        { share: REVEAL_DESECRATED_SHARE, filter: desecratedOnly },
        { share: 1 - REVEAL_DESECRATED_SHARE, filter: ordinary },
      ],
    ],
  };
  return [
    {
      sides: [side],
      pools: [
        ...(lord ? [[{ share: 1, filter: (e: Entry) => desecratedOnly(e) && e.mod.lord === lord }]] : []),
        [{ share: 1, filter: desecratedOnly }],
        [{ share: 1, filter: ordinary }],
      ],
    },
    later,
    later,
  ];
};

/** Exact chance that a reveal offers at least one mod that completes the targets, and one that adds a target. */
function revealHit(
  data: CraftData,
  base: CraftBase,
  state: ItemState,
  mods: readonly ItemMod[],
  side: Affix,
  minLevel: number,
  lord: Lord | null,
  targets: readonly Target[],
): { complete: number; progress: number; offers: Map<string, number> } {
  const bits = targetBits(targets);
  const mask0 = maskOf(data, mods, targets);
  const full = (1 << targets.length) - 1;
  const entries = poolEntries(data, base, state.itemLevel, minLevel, 'reveal', (m) => {
    const b = bits(m);
    return (targets.length && (mask0 | b) === full ? 1 : 0) | (b & ~mask0 ? 2 : 0);
  });
  const totals = emptyTotals();
  const nodes = drawExact(
    entries,
    [startNode(data, mods, 0, 1)],
    revealPicks(side, lord),
    Number.POSITIVE_INFINITY,
    totals,
  );
  let complete = 0;
  let progress = 0;
  for (const n of nodes) {
    if (n.mask & 1) complete += n.p;
    if (n.mask & 2) progress += n.p;
  }
  return { complete, progress, offers: totals.marginals };
}

const twice = (p: number) => 1 - (1 - p) ** 2;

/** Exact outcome chances of one action, with omens, item level, taken groups and free slots applied. */
export function actionOdds(
  data: CraftData,
  state: ItemState,
  input: ActionInput,
  targets: readonly Target[] = [],
): Odds {
  const out = NO_ODDS(input.action);
  const { effect, reasons } = resolveEffect(data, state, input);
  if (!effect) return { ...out, reasons };
  const base = data.base(state.base)!;
  out.notes = [...effect.notes];
  const bits = targetBits(targets);
  const full = (1 << targets.length) - 1;
  const mask0 = maskOf(data, state.mods, targets);
  let complete = 0;
  let progress = 0;
  const score = (mask: number, p: number) => {
    if (mask === full) complete += p;
    if (mask & ~mask0) progress += p;
  };

  const rarity = effect.rarity ?? state.rarity;
  const limit = AFFIX_LIMIT[rarity];
  const branches: Array<{ mods: ItemMod[]; p: number }> = [];
  if (effect.remove) {
    const ways = combinations(removable(data, state.mods, effect.remove), effect.remove.count);
    const removes = new Map<number, number>();
    for (const way of ways) {
      const p = 1 / ways.length;
      branches.push({ mods: state.mods.filter((_m, i) => !way.includes(i)), p });
      for (const i of way) removes.set(i, (removes.get(i) ?? 0) + p);
    }
    out.removes = [...removes].map(([index, p]) => ({ index, p })).sort((a, b) => a.index - b.index);
  } else branches.push({ mods: state.mods, p: 1 });

  const totals = emptyTotals();

  for (const b of branches) {
    if (effect.fixed) {
      const can = effect.fixed.filter((f) => fits(data, b.mods, f, rarity));
      for (const f of can) {
        const p = b.p / can.length;
        totals.marginals.set(f.id, (totals.marginals.get(f.id) ?? 0) + p);
        totals.sides[f.affix] += p;
        score(maskOf(data, [...b.mods, { modId: f.id, affix: f.affix, values: [] }], targets), p);
      }
      continue;
    }
    const mods = b.mods;
    const mask = maskOf(data, mods, targets);
    if (effect.add) {
      const entries = poolEntries(data, base, state.itemLevel, effect.add.minLevel, 'item', bits);
      const picks = effect.add.sides.map((s): PickSpec => ({ sides: s ? [s] : AFFIXES }));
      for (const n of drawExact(entries, [startNode(data, mods, mask, b.p)], picks, limit, totals))
        score(n.mask, n.p);
    } else if (effect.desecrate) {
      const w = desecrateSideWeights(data, base, { ...state, mods }, effect);
      const total = w.prefix + w.suffix;
      if (total <= 0) return { ...out, reasons: ['No desecrated mod can roll on this item.'], notes: [] };
      for (const s of AFFIXES) {
        const ps = (b.p * w[s]) / total;
        if (ps <= 0) continue;
        out.sides[s] += ps;
        if (!targets.length) continue;
        const hit = revealHit(data, base, state, mods, s, effect.desecrate.hidden.minLevel, null, targets);
        complete += ps * hit.complete;
        progress += ps * hit.progress;
      }
    } else if (effect.reveal) {
      const hidden = mods.find((m) => m.hidden)!;
      const rest = mods.filter((m) => m !== hidden);
      const hit = revealHit(
        data,
        base,
        state,
        rest,
        hidden.affix,
        hidden.hidden!.minLevel,
        effect.reveal.lord,
        targets,
      );
      out.offers = [...hit.offers].map(([modId, p]) => ({ modId, p })).sort((a, b) => b.p - a.p);
      if (out.offers.length === 0)
        return { ...out, reasons: ['No mod can be offered for this desecrated mod.'] };
      const echo = effect.reveal.echo;
      complete += b.p * (echo ? twice(hit.complete) : hit.complete);
      progress += b.p * (echo ? twice(hit.progress) : hit.progress);
    } else score(mask, b.p);
  }

  if (effect.add) {
    if (totals.sides.prefix + totals.sides.suffix <= 0)
      return { ...out, reasons: ['No mod can roll on this item with these omens.'], notes: [] };
    out.sides = totals.sides;
  }
  if (effect.fixed && !effect.add) out.sides = totals.sides;
  out.adds = [...totals.marginals]
    .map(([modId, p]) => ({ modId, p }))
    .sort((a, b) => b.p - a.p || a.modId.localeCompare(b.modId));
  if (effect.fracture) {
    const idx = fracturable(state.mods);
    out.fractures = idx.map((index) => ({ index, p: 1 / idx.length }));
  }
  out.rerolls = effect.reroll;
  if (targets.length) out.target = { complete, progress };
  if ([...out.adds, ...out.offers].some((c) => data.estimated(c.modId, base)))
    out.notes.push(estimateNote(data));
  out.estimate = out.notes.length > 0;
  out.allowed = true;
  return out;
}
