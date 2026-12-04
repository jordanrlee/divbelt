import { applyAction, chooseReveal, revealOptions } from './apply';
import { currency } from './catalog';
import type { CraftData } from './data';
import { maskOf, targetBits } from './pool';
import { seededRng, type Rng } from './rng';
import type { ActionInput, Affix, CraftBase, ItemState, Target } from './types';

/** One tier of a family, for pickers. */
export interface TierView {
  modId: string;
  tier: number;
  level: number;
  name: string;
}

/** A mod family the base can roll, best tier first. */
export interface FamilyView {
  key: string;
  affix: Affix;
  /** The mod text with "#" for each number. */
  label: string;
  desecrated: boolean;
  tiers: TierView[];
}

/** Every family the base can roll from orbs and from desecration. */
export function families(data: CraftData, base: CraftBase): FamilyView[] {
  const byKey = new Map<string, FamilyView>();
  for (const m of [...data.pool(base, 'item'), ...data.pool(base, 'desecrated')]) {
    if (byKey.has(m.family)) continue;
    const tiers = data.family(base, m.family);
    byKey.set(m.family, {
      key: m.family,
      affix: m.affix,
      label: m.lines.map((l) => l.template).join(', ') || m.name,
      desecrated: tiers.every((t) => t.domain === 'desecrated'),
      tiers: tiers.map((t, i) => ({ modId: t.id, tier: i + 1, level: t.level, name: t.name })),
    });
  }
  return [...byKey.values()].sort(
    (a, b) =>
      (a.affix === b.affix ? 0 : a.affix === 'prefix' ? -1 : 1) ||
      Number(a.desecrated) - Number(b.desecrated) ||
      a.label.localeCompare(b.label),
  );
}

export interface PlanStepResult {
  /** Share of runs that tried this step. */
  reached: number;
  /** Share of runs that stopped here because the step could not be used. */
  blocked: number;
  /** Share of runs in which this step added a target mod. */
  progress: number;
}

export interface PlanResult {
  runs: number;
  seed: number;
  /** Share of runs that end with every target. */
  success: number;
  steps: PlanStepResult[];
}

/** Runs the plan many times with one seeded random source; the same seed gives the same result. */
export function simulatePlan(
  data: CraftData,
  start: ItemState,
  steps: readonly ActionInput[],
  targets: readonly Target[],
  opts: { runs: number; seed: number },
): PlanResult {
  const rng = seededRng(opts.seed);
  const runs = Math.max(1, Math.floor(opts.runs));
  const full = (1 << targets.length) - 1;
  const tally = steps.map(() => ({ reached: 0, blocked: 0, progress: 0 }));
  let success = 0;
  for (let r = 0; r < runs; r++) {
    let state = start;
    for (let k = 0; k < steps.length; k++) {
      const step = steps[k]!;
      const t = tally[k]!;
      t.reached++;
      const before = maskOf(data, state.mods, targets);
      const next =
        currency(step.action)?.kind === 'reveal'
          ? revealStep(data, state, step, targets, rng, before)
          : applyAction(data, state, step, rng);
      if (!next.ok) {
        t.blocked++;
        break;
      }
      state = 'state' in next ? next.state : next.result.state;
      if (maskOf(data, state.mods, targets) & ~before) t.progress++;
    }
    if (targets.length && maskOf(data, state.mods, targets) === full) success++;
  }
  return {
    runs,
    seed: opts.seed,
    success: success / runs,
    steps: tally.map((t) => ({
      reached: t.reached / runs,
      blocked: t.blocked / runs,
      progress: t.progress / runs,
    })),
  };
}

/** A reveal in a plan picks a mod that completes the targets, else one that adds a target, else the first. */
function revealStep(
  data: CraftData,
  state: ItemState,
  step: ActionInput,
  targets: readonly Target[],
  rng: Rng,
  before: number,
): { ok: true; state: ItemState } | { ok: false; reasons: string[] } {
  const bits = targetBits(targets);
  const full = (1 << targets.length) - 1;
  const rank = (id: string) => {
    const mod = data.mod(id);
    const b = mod ? bits(mod) : 0;
    return (before | b) === full && targets.length ? 2 : b & ~before ? 1 : 0;
  };
  const echo = (step.omens ?? []).includes('abyssal-echoes');
  let offered = revealOptions(data, state, step.omens ?? [], rng);
  if (!offered.ok) return offered;
  if (echo && Math.max(...offered.options.map(rank)) === 0) {
    const again = revealOptions(data, state, step.omens ?? [], rng);
    if (again.ok) offered = again;
  }
  const best = [...offered.options].sort((a, b) => rank(b) - rank(a))[0]!;
  return chooseReveal(data, state, best, rng);
}
