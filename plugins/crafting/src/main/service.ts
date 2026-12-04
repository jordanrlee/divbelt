import {
  actionOdds,
  applyAction,
  BUNDLED_ESSENCES,
  BUNDLED_WEIGHTS,
  chooseReveal,
  CURRENCIES,
  currency,
  families,
  GENERAL_RULES,
  modLabel,
  omen,
  omensFor,
  PICK_ESSENCE,
  renderLines,
  resolveEffect,
  revealOptions,
  seededRng,
  simulatePlan,
  viewItem,
  weightNote,
  type ActionInput,
  type Chance,
  type CraftData,
  type ItemMod,
  type ItemState,
  type Target,
} from '@divbelt/crafting';
import type { PriceIndex } from '@divbelt/economy';
import type {
  ActionState,
  ApplyView,
  BaseHit,
  CalcRow,
  Catalog,
  EssenceOption,
  FamilyOption,
  LineChance,
  OddsView,
  OutcomeRow,
  PlanView,
  RevealOption,
  Snapshot,
} from '../shared/types';

export function catalogView(): Catalog {
  return {
    currencies: CURRENCIES.map((c) => ({
      id: c.id,
      name: c.name,
      group: c.group,
      summary: c.summary,
      uncertain: c.uncertain ?? null,
      needsEssence: c.group === 'essence',
      omens: omensFor(c.id).map((o) => ({
        id: o.id,
        name: o.name,
        summary: o.summary,
        uncertain: o.uncertain ?? null,
      })),
    })),
    rules: [...GENERAL_RULES],
    weightNote: weightNote({ table: BUNDLED_WEIGHTS }),
  };
}

/** Essences that apply to the base, for the essence picker: name, the action that uses it, and its mods. */
export function essenceOptions(cd: CraftData, baseName: string): EssenceOption[] {
  const base = cd.base(baseName);
  if (!base) return [];
  return cd.essences(base).map((e) => ({
    name: e.name,
    action: e.removes ? 'essence-perfect' : 'essence',
    mods: e.mods.map((m) => modLabel(m)),
  }));
}

/** Craftable bases whose name contains the query; names that start with it come first. */
export function searchBases(cd: CraftData, query: string, limit = 40): BaseHit[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return cd
    .bases()
    .map((b) => ({ b, i: b.name.toLowerCase().indexOf(q) }))
    .filter((x) => x.i >= 0)
    .sort((a, b) => Number(a.i !== 0) - Number(b.i !== 0) || a.b.name.localeCompare(b.b.name))
    .slice(0, limit)
    .map(({ b }) => ({ name: b.name, itemClass: b.itemClass, dropLevel: b.dropLevel }));
}

export function snapshot(cd: CraftData, state: ItemState): Snapshot | null {
  const view = viewItem(cd, state);
  return view ? { state, view } : null;
}

/** Whether each currency fits the item, before omens and essence picks. */
export function actionStates(cd: CraftData, state: ItemState): ActionState[] {
  return CURRENCIES.map((c) => {
    const { reasons } = resolveEffect(cd, state, { action: c.id });
    const blocking = reasons.filter((r) => r !== PICK_ESSENCE);
    return { id: c.id, allowed: blocking.length === 0, reason: blocking[0] ?? null };
  });
}

/** The label of an item mod, with its rolled values. */
function itemModLabel(cd: CraftData, m: ItemMod): string {
  const mod = m.modId ? cd.mod(m.modId) : undefined;
  return mod ? renderLines(mod.lines, m.values).join(', ') : `Unrevealed desecrated ${m.affix}`;
}

/** Sums mod chances by family, best family first, tiers best first. */
function byFamily(cd: CraftData, state: ItemState, chances: Chance[]): OutcomeRow[] {
  const base = cd.base(state.base)!;
  const rows = new Map<string, OutcomeRow>();
  for (const c of chances) {
    const mod = cd.mod(c.modId);
    if (!mod) continue;
    let row = rows.get(mod.family);
    if (!row) {
      row = {
        key: mod.family,
        label: mod.lines.map((l) => l.template).join(', ') || mod.name,
        affix: mod.affix,
        desecrated: mod.domain === 'desecrated',
        p: 0,
        tiers: [],
      };
      rows.set(mod.family, row);
    }
    row.p += c.p;
    row.tiers.push({ modId: mod.id, name: modLabel(mod), tier: cd.tier(mod.id, base)?.tier ?? 0, p: c.p });
  }
  const out = [...rows.values()];
  for (const r of out) r.tiers.sort((a, b) => a.tier - b.tier);
  return out.sort((a, b) => b.p - a.p || a.label.localeCompare(b.label));
}

export function oddsView(
  cd: CraftData,
  state: ItemState,
  input: ActionInput,
  targets: Target[] = [],
): OddsView {
  const o = actionOdds(cd, state, input, targets);
  const line = (index: number, p: number): LineChance => ({ label: itemModLabel(cd, state.mods[index]!), p });
  return {
    action: o.action,
    allowed: o.allowed,
    reasons: o.reasons,
    adds: byFamily(cd, state, o.adds),
    addCount: Math.round(o.sides.prefix + o.sides.suffix),
    removes: o.removes.map((r) => line(r.index, r.p)),
    fractures: o.fractures.map((r) => line(r.index, r.p)),
    offers: byFamily(cd, state, o.offers),
    sides: o.sides,
    rerolls: o.rerolls,
    target: o.target,
    notes: o.notes,
    estimate: o.estimate,
  };
}

export function applyView(cd: CraftData, state: ItemState, input: ActionInput, seed: number): ApplyView {
  const r = applyAction(cd, state, input, seededRng(seed));
  if (!r.ok) return { ok: false, reasons: r.reasons, state: null, message: '' };
  const { result } = r;
  const name = input.essence ?? currency(input.action)?.name ?? input.action;
  const omens = (input.omens ?? []).map((id) => omen(id)?.name).filter(Boolean);
  const label = (id: string) => {
    const mod = cd.mod(id);
    const m = result.state.mods.find((x) => x.modId === id);
    return mod && m ? renderLines(mod.lines, m.values).join(', ') : id;
  };
  const parts: string[] = [];
  if (result.removed.length)
    parts.push(`removed ${result.removed.map((m) => itemModLabel(cd, m)).join('; ')}`);
  if (result.added.length) parts.push(`added ${result.added.map(label).join('; ')}`);
  if (result.fractured !== null)
    parts.push(`fractured ${itemModLabel(cd, result.state.mods[result.fractured]!)}`);
  if (result.state.mods.some((m) => m.hidden) && !state.mods.some((m) => m.hidden))
    parts.push(`added an unrevealed desecrated ${result.state.mods.find((m) => m.hidden)!.affix}`);
  if (input.action === 'divine') parts.push('rerolled the values');
  const head = omens.length ? `${name} with ${omens.join(', ')}` : name;
  return {
    ok: true,
    reasons: [],
    state: result.state,
    message: `${head}: ${parts.join(', ') || 'no change'}.`,
  };
}

export function revealView(
  cd: CraftData,
  state: ItemState,
  omens: string[],
  seed: number,
): { options: RevealOption[]; reasons: string[] } {
  const r = revealOptions(cd, state, omens, seededRng(seed));
  if (!r.ok) return { options: [], reasons: r.reasons };
  const base = cd.base(state.base)!;
  return {
    options: r.options.map((id) => ({
      modId: id,
      label: modLabel(cd.mod(id)!),
      tier: cd.tier(id, base)?.tier ?? null,
    })),
    reasons: [],
  };
}

export function revealPick(cd: CraftData, state: ItemState, modId: string, seed: number): ApplyView {
  const r = chooseReveal(cd, state, modId, seededRng(seed));
  if (!r.ok) return { ok: false, reasons: r.reasons, state: null, message: '' };
  const m = r.state.mods.find((x) => x.modId === modId && x.desecrated)!;
  return {
    ok: true,
    reasons: [],
    state: r.state,
    message: `Well of Souls: revealed ${itemModLabel(cd, m)}.`,
  };
}

export function familyOptions(cd: CraftData, baseName: string): FamilyOption[] {
  const base = cd.base(baseName);
  return base ? families(cd, base) : [];
}

/** Price per use of an action with its omens; null when any part has no price. */
export function costOf(input: ActionInput, prices: Record<string, number | null>): number | null {
  let sum = (input.essence ? prices[input.essence] : prices[input.action]) ?? null;
  for (const o of input.omens ?? []) {
    const p = prices[o] ?? null;
    sum = sum === null || p === null ? null : sum + p;
  }
  return sum;
}

/** Divine price per use of every currency, omen and bundled essence; essences are keyed by name. */
export function priceTable(index: PriceIndex | null): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  const look = (name: string) => index?.find(name)?.value ?? null;
  for (const e of BUNDLED_ESSENCES.essences) out[e.name] = look(e.name);
  for (const c of CURRENCIES) {
    if (c.kind === 'reveal') out[c.id] = 0;
    else if (c.group === 'essence') out[c.id] = null;
    else out[c.id] = look(c.name);
    for (const o of omensFor(c.id)) out[o.id] ??= look(o.name);
  }
  return out;
}

const actionLabel = (input: ActionInput): string => {
  const name = input.essence ?? currency(input.action)?.name ?? input.action;
  const omens = (input.omens ?? []).map((o) => omen(o)?.name ?? o);
  return omens.length ? `${name} with ${omens.join(', ')}` : name;
};

/** Every currency, alone and with each single omen, ranked by expected cost to add a target. */
export function calcRows(
  cd: CraftData,
  state: ItemState,
  targets: Target[],
  prices: Record<string, number | null>,
): CalcRow[] {
  if (!targets.length) return [];
  const rows: CalcRow[] = [];
  const base = cd.base(state.base);
  const essences = base ? cd.essences(base) : [];
  for (const c of CURRENCIES) {
    // an essence action is one row per essence that fits the base
    const names =
      c.group === 'essence'
        ? essences.filter((e) => e.removes === (c.kind === 'perfect-essence')).map((e) => e.name)
        : [null];
    for (const essence of names)
      for (const o of [null, ...omensFor(c.id).map((x) => x.id)]) {
        const input: ActionInput = {
          action: c.id,
          ...(o ? { omens: [o] } : {}),
          ...(essence ? { essence } : {}),
        };
        const odds = actionOdds(cd, state, input, targets);
        if (!odds.allowed || !odds.target) continue;
        const cost = costOf(input, prices);
        const p = odds.target.progress;
        rows.push({
          action: c.id,
          omen: o,
          essence,
          label: actionLabel(input),
          progress: p,
          complete: odds.target.complete,
          cost,
          expected: cost !== null && p > 0 ? cost / p : null,
          estimate: odds.estimate,
          notes: odds.notes,
        });
      }
  }
  const rank = (r: CalcRow) => (r.progress <= 0 ? 2 : r.expected === null ? 1 : 0);
  return rows.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (a.expected ?? 0) - (b.expected ?? 0) ||
      b.progress - a.progress ||
      a.label.localeCompare(b.label),
  );
}

export function planView(
  cd: CraftData,
  state: ItemState,
  steps: ActionInput[],
  targets: Target[],
  prices: Record<string, number | null>,
  runs: number,
  seed: number,
): PlanView {
  const r = simulatePlan(cd, state, steps, targets, { runs, seed });
  const views = r.steps.map((s, i) => ({
    ...s,
    label: actionLabel(steps[i]!),
    cost: costOf(steps[i]!, prices),
  }));
  let costPerRun: number | null = 0;
  for (const s of views) {
    const used = s.reached - s.blocked;
    if (used <= 0) continue;
    costPerRun = costPerRun === null || s.cost === null ? null : costPerRun + used * s.cost;
  }
  return {
    runs: r.runs,
    seed: r.seed,
    success: r.success,
    steps: views,
    costPerRun,
    costPerSuccess: costPerRun !== null && r.success > 0 ? costPerRun / r.success : null,
  };
}
