import type { KvStore } from '@divbelt/storage';
import { NAME_MAX, type PlanInput, type PlanState, type SavedPlan } from '../shared/types';

const PLANS = 'plans';
const DRAFT = 'draft';

const cleanName = (name: unknown): string =>
  typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX) : '';

const cleanNodes = (nodes: unknown): number[] =>
  Array.isArray(nodes) ? [...new Set(nodes.filter((n): n is number => Number.isInteger(n)))] : [];

function cleanPlan(v: unknown): SavedPlan | null {
  const p = v as Partial<SavedPlan> | null;
  if (!p || typeof p.id !== 'string' || typeof p.className !== 'string') return null;
  return {
    id: p.id,
    name: cleanName(p.name) || 'Plan',
    className: p.className,
    ascendancyId: typeof p.ascendancyId === 'string' ? p.ascendancyId : null,
    nodes: cleanNodes(p.nodes),
    createdAt: Number(p.createdAt) || 0,
    updatedAt: Number(p.updatedAt) || 0,
  };
}

/** Named plans and the working draft, in the plugin's key/value store. */
export class PlanStore {
  constructor(
    private readonly store: KvStore,
    private readonly newId: () => string,
    private readonly now: () => number = Date.now,
  ) {}

  private all(): SavedPlan[] {
    const raw = this.store.get<unknown>(PLANS, []);
    return Array.isArray(raw) ? raw.map(cleanPlan).filter((p): p is SavedPlan => p !== null) : [];
  }

  /** Saved plans, last edited first. */
  list(): SavedPlan[] {
    return this.all().sort((a, b) => b.updatedAt - a.updatedAt || a.name.localeCompare(b.name));
  }

  /** Saves a new plan, or overwrites the plan with `id`; null when `id` is unknown or the input is bad. */
  save(input: PlanInput, id?: string | null): SavedPlan | null {
    if (!input || typeof input.className !== 'string' || !input.className) return null;
    const plans = this.all();
    const at = this.now();
    const fields = {
      className: input.className,
      ascendancyId: typeof input.ascendancyId === 'string' ? input.ascendancyId : null,
      nodes: cleanNodes(input.nodes),
      updatedAt: at,
    };
    if (id) {
      const i = plans.findIndex((p) => p.id === id);
      if (i < 0) return null;
      const name = cleanName(input.name) || plans[i]!.name;
      plans[i] = { ...plans[i]!, ...fields, name };
      this.store.set(PLANS, plans);
      return plans[i]!;
    }
    const taken = new Set(plans.map((p) => p.name));
    let name = cleanName(input.name);
    for (let n = plans.length + 1; !name || taken.has(name); n++) name = `Plan ${n}`;
    const plan: SavedPlan = { id: this.newId(), name, ...fields, createdAt: at };
    this.store.set(PLANS, [...plans, plan]);
    return plan;
  }

  rename(id: string, name: string): boolean {
    const clean = cleanName(name);
    const plans = this.all();
    const p = plans.find((x) => x.id === id);
    if (!p || !clean) return false;
    p.name = clean;
    p.updatedAt = this.now();
    this.store.set(PLANS, plans);
    return true;
  }

  remove(id: string): boolean {
    const plans = this.all();
    const rest = plans.filter((p) => p.id !== id);
    if (rest.length === plans.length) return false;
    this.store.set(PLANS, rest);
    return true;
  }

  /** The plan being edited, kept between visits to the page. */
  draft(): (PlanState & { planId: string | null }) | null {
    const d = this.store.get<Partial<PlanState & { planId: string | null }> | null>(DRAFT, null);
    if (!d || typeof d !== 'object') return null;
    return {
      classIndex: Number.isInteger(d.classIndex) ? d.classIndex! : null,
      ascendancyId: typeof d.ascendancyId === 'string' ? d.ascendancyId : null,
      nodes: cleanNodes(d.nodes),
      planId: typeof d.planId === 'string' ? d.planId : null,
    };
  }

  setDraft(d: PlanState & { planId: string | null }): void {
    this.store.set(DRAFT, {
      classIndex: Number.isInteger(d?.classIndex) ? d.classIndex : null,
      ascendancyId: typeof d?.ascendancyId === 'string' ? d.ascendancyId : null,
      nodes: cleanNodes(d?.nodes),
      planId: typeof d?.planId === 'string' ? d.planId : null,
    });
  }
}
