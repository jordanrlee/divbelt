import type { ActionInput, Affix, CurrencyDef, ItemState, ItemView, Target } from '@divbelt/crafting';
import type { CurrencyUnit } from '@divbelt/economy';

export interface OmenInfo {
  id: string;
  name: string;
  summary: string;
  uncertain: string | null;
}

export interface CurrencyInfo {
  id: string;
  name: string;
  group: CurrencyDef['group'];
  summary: string;
  uncertain: string | null;
  omens: OmenInfo[];
  /** The action needs an essence picked. */
  needsEssence: boolean;
}

export interface Catalog {
  currencies: CurrencyInfo[];
  rules: string[];
  weightNote: string;
}

/** An essence that applies to a base: the action that uses it and the mods it may give. */
export interface EssenceOption {
  name: string;
  action: 'essence' | 'essence-perfect';
  mods: string[];
}

export interface BaseHit {
  name: string;
  itemClass: string;
  dropLevel: number;
}

/** An item state with its rendered view. */
export interface Snapshot {
  state: ItemState;
  view: ItemView;
}

export interface ActionState {
  id: string;
  allowed: boolean;
  reason: string | null;
}

/** A mod family the base can roll, for the target picker. */
export interface FamilyOption {
  key: string;
  affix: Affix;
  label: string;
  desecrated: boolean;
  tiers: Array<{ modId: string; tier: number; level: number; name: string }>;
}

/** The chance of one mod family, summed over its tiers. */
export interface OutcomeRow {
  key: string;
  label: string;
  affix: Affix;
  desecrated: boolean;
  p: number;
  tiers: Array<{ modId: string; name: string; tier: number; p: number }>;
}

export interface LineChance {
  label: string;
  p: number;
}

export interface OddsView {
  action: string;
  allowed: boolean;
  reasons: string[];
  adds: OutcomeRow[];
  /** Number of mods the action adds when it works. */
  addCount: number;
  removes: LineChance[];
  fractures: LineChance[];
  offers: OutcomeRow[];
  sides: { prefix: number; suffix: number };
  rerolls: boolean;
  target: { complete: number; progress: number } | null;
  notes: string[];
  estimate: boolean;
}

export interface PriceInfo {
  /** Divine orbs per use, by currency or omen id; null when unpriced. */
  byId: Record<string, number | null>;
  rates: { exalted: number; chaos: number } | null;
  unit: CurrencyUnit | 'auto';
  error: string | null;
}

export interface CalcRow {
  action: string;
  omen: string | null;
  /** The essence name for an essence row. */
  essence: string | null;
  label: string;
  progress: number;
  complete: number;
  /** Divine orbs per use; null when a part has no price. */
  cost: number | null;
  /** Cost divided by the chance to add a target. */
  expected: number | null;
  estimate: boolean;
  notes: string[];
}

export interface PlanStepView {
  label: string;
  reached: number;
  blocked: number;
  progress: number;
  cost: number | null;
}

export interface PlanView {
  runs: number;
  seed: number;
  success: number;
  steps: PlanStepView[];
  costPerRun: number | null;
  costPerSuccess: number | null;
}

/** The simulator session the app keeps between restarts. */
export interface Session {
  /** Item states, oldest first; the last is the current item. */
  history: ItemState[];
  /** What each step did; one entry per history entry after the first. */
  log: string[];
  name: string | null;
  seed: number;
  targets: Target[];
  plan: ActionInput[];
}

export const EMPTY_SESSION: Session = { history: [], log: [], name: null, seed: 1, targets: [], plan: [] };

export interface ApplyView {
  ok: boolean;
  reasons: string[];
  state: ItemState | null;
  /** One line about what happened. */
  message: string;
}

export interface RevealOption {
  modId: string;
  label: string;
  tier: number | null;
}

/** The result of the hover hotkey. */
export interface Hovered {
  id: number;
  status: 'loading' | 'done' | 'error';
  error: string | null;
  name: string | null;
  snapshot: Snapshot | null;
  unmatched: string[];
}
