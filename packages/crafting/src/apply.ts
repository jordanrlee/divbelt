import type { CraftData } from './data';
import { AFFIX_LIMIT, fits, fracturable, removable, resolveEffect } from './effect';
import { desecrateSideWeights, revealPicks } from './odds';
import { eligible, poolEntries, splitPick, startNode, type Entry, type PickSpec } from './pool';
import { pickWeighted, rollSlot, type Rng } from './rng';
import { allSlots } from './text';
import { AFFIXES, type ActionInput, type CraftMod, type ItemMod, type ItemState } from './types';

/** Fresh values for every slot of a mod. */
export const rollValues = (mod: CraftMod, rng: Rng): number[] =>
  allSlots(mod.lines).map((s) => rollSlot(rng, s.min, s.max, s.decimals));

export interface ApplyResult {
  state: ItemState;
  /** Mod ids the action added. */
  added: string[];
  removed: ItemMod[];
  /** Index of the mod that became fractured. */
  fractured: number | null;
}

export type ApplyOutcome = { ok: true; result: ApplyResult } | { ok: false; reasons: string[] };

const pick = <T>(rng: Rng, items: readonly T[]): T => items[Math.floor(rng.next() * items.length)]!;

/** Draws one mod for a pick: a part by its share, then a mod of the part by weight; null when none can roll. */
function drawOne(rng: Rng, spec: PickSpec, can: readonly Entry[]): Entry | null {
  const parts = splitPick(spec, can, (e) => e);
  const k = pickWeighted(
    rng,
    parts.map((part) => part.share),
  );
  if (k < 0) return null;
  const list = parts[k]!.list;
  const i = pickWeighted(
    rng,
    list.map((e) => e.weight),
  );
  return i < 0 ? null : list[i]!;
}

/** Uses one action on the item with the given random source; the input state is not changed. */
export function applyAction(data: CraftData, state: ItemState, input: ActionInput, rng: Rng): ApplyOutcome {
  const { effect, reasons } = resolveEffect(data, state, input);
  if (!effect) return { ok: false, reasons };
  if (effect.reveal) return { ok: false, reasons: ['Reveal the mod by picking one of the offered mods.'] };
  const base = data.base(state.base)!;
  let mods: ItemMod[] = state.mods.map((m) => ({ ...m, values: [...m.values] }));
  const result: ApplyResult = { state, added: [], removed: [], fractured: null };

  if (effect.remove) {
    let idx = removable(data, mods, effect.remove);
    const take: number[] = [];
    for (let k = 0; k < effect.remove.count && idx.length; k++) {
      const i = pick(rng, idx);
      take.push(i);
      idx = idx.filter((x) => x !== i);
    }
    result.removed = take.map((i) => mods[i]!);
    mods = mods.filter((_m, i) => !take.includes(i));
  }
  const rarity = effect.rarity ?? state.rarity;
  if (effect.fixed) {
    const can = effect.fixed.filter((f) => fits(data, mods, f, rarity));
    if (!can.length) return { ok: false, reasons: ['The item has no room for the essence mod.'] };
    const f = pick(rng, can);
    mods.push({ modId: f.id, affix: f.affix, values: rollValues(f, rng) });
    result.added.push(f.id);
  }
  if (effect.add) {
    const entries = poolEntries(data, base, state.itemLevel, effect.add.minLevel, 'item');
    for (const side of effect.add.sides) {
      const spec: PickSpec = { sides: side ? [side] : AFFIXES };
      const can = eligible(entries, startNode(data, mods, 0, 1), spec, AFFIX_LIMIT[rarity]);
      const hit = drawOne(rng, spec, can);
      if (!hit) {
        if (result.added.length === 0)
          return { ok: false, reasons: ['No mod can roll on this item with these omens.'] };
        continue;
      }
      const mod = hit.mod;
      mods.push({ modId: mod.id, affix: mod.affix, values: rollValues(mod, rng) });
      result.added.push(mod.id);
    }
  }
  if (effect.desecrate) {
    const w = desecrateSideWeights(data, base, { ...state, mods }, effect);
    const i = pickWeighted(rng, [w.prefix, w.suffix]);
    if (i < 0) return { ok: false, reasons: ['No desecrated mod can roll on this item.'] };
    mods.push({
      modId: null,
      affix: AFFIXES[i]!,
      values: [],
      desecrated: true,
      hidden: effect.desecrate.hidden,
    });
  }
  if (effect.fracture) {
    const i = pick(rng, fracturable(mods));
    mods[i] = { ...mods[i]!, fractured: true };
    result.fractured = i;
  }
  if (effect.reroll) {
    mods = mods.map((m) => {
      const mod = m.modId ? data.mod(m.modId) : undefined;
      return mod && !m.fractured ? { ...m, values: rollValues(mod, rng) } : m;
    });
  }
  result.state = { ...state, rarity, mods };
  return { ok: true, result };
}

/** Draws the mods a reveal offers for the item's unrevealed desecrated mod. */
export function revealOptions(
  data: CraftData,
  state: ItemState,
  omens: string[],
  rng: Rng,
): { ok: true; options: string[] } | { ok: false; reasons: string[] } {
  const { effect, reasons } = resolveEffect(data, state, { action: 'reveal', omens });
  if (!effect?.reveal) return { ok: false, reasons };
  const base = data.base(state.base)!;
  const hidden = state.mods.find((m) => m.hidden)!;
  const rest = state.mods.filter((m) => m !== hidden);
  const entries = poolEntries(data, base, state.itemLevel, hidden.hidden!.minLevel, 'reveal');
  const options: string[] = [];
  const taken = [...rest];
  for (const spec of revealPicks(hidden.affix, effect.reveal.lord)) {
    const can = eligible(entries, startNode(data, taken, 0, 1), spec, Number.POSITIVE_INFINITY);
    const hit = drawOne(rng, spec, can);
    if (!hit) continue;
    const mod = hit.mod;
    options.push(mod.id);
    taken.push({ modId: mod.id, affix: mod.affix, values: [] });
  }
  if (!options.length) return { ok: false, reasons: ['No mod can be offered for this desecrated mod.'] };
  return { ok: true, options };
}

/** Replaces the unrevealed desecrated mod with the picked option. */
export function chooseReveal(
  data: CraftData,
  state: ItemState,
  modId: string,
  rng: Rng,
): { ok: true; state: ItemState } | { ok: false; reasons: string[] } {
  const index = state.mods.findIndex((m) => m.hidden);
  const mod = data.mod(modId);
  const hidden = state.mods[index];
  if (!hidden || !mod) return { ok: false, reasons: ['Nothing to reveal.'] };
  if (mod.affix !== hidden.affix) return { ok: false, reasons: ['That mod is on the other side.'] };
  const mods = [...state.mods];
  mods[index] = { modId: mod.id, affix: mod.affix, values: rollValues(mod, rng), desecrated: true };
  return { ok: true, state: { ...state, mods } };
}
