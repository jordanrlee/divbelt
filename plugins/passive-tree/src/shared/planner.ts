import { connectedTo, findClass, pathTo } from '@divbelt/tree';
import { ascendancyArea, rootsOf, type TreeModel } from './compact';
import type { PlanState } from './types';

export const EMPTY_PLAN: PlanState = { classIndex: null, ascendancyId: null, nodes: [] };

/** Every allocated node of a plan, the class and ascendancy starts included. */
export function allocatedOf(model: TreeModel, s: PlanState): Set<number> {
  return new Set([...rootsOf(model, s.classIndex, s.ascendancyId), ...s.nodes]);
}

/** The nodes a click on `id` would add, in order; empty when it adds nothing. */
export function previewPath(model: TreeModel, s: PlanState, id: number): number[] {
  if (s.classIndex === null) return [];
  const node = model.tree.nodes.get(id);
  if (!node || node.kind === 'classStart' || node.kind === 'ascendancyStart') return [];
  if (node.ascendancy && node.ascendancy !== ascendancyArea(model, s.ascendancyId)) return [];
  return pathTo(model.tree, allocatedOf(model, s), id) ?? [];
}

/** Adds the shortest path to a node. */
export function allocate(model: TreeModel, s: PlanState, id: number): PlanState {
  const path = previewPath(model, s, id);
  return path.length ? { ...s, nodes: [...s.nodes, ...path] } : s;
}

/** Keeps only the nodes still linked to the starts through allocated nodes. */
function prune(model: TreeModel, s: PlanState, nodes: number[]): PlanState {
  const roots = rootsOf(model, s.classIndex, s.ascendancyId);
  const keep = connectedTo(model.tree, new Set([...roots, ...nodes]), roots);
  return { ...s, nodes: nodes.filter((n) => keep.has(n) && !roots.includes(n)) };
}

/** Removes a node and every node that loses its link to the starts. */
export function deallocate(model: TreeModel, s: PlanState, id: number): PlanState {
  if (!s.nodes.includes(id)) return s;
  return prune(
    model,
    s,
    s.nodes.filter((n) => n !== id),
  );
}

/** Switches class or ascendancy and keeps the nodes that stay linked to the new starts. */
export function setClass(
  model: TreeModel,
  s: PlanState,
  classIndex: number,
  ascendancyId: string | null,
): PlanState {
  if (s.classIndex === classIndex && s.ascendancyId === ascendancyId) return s;
  return prune(model, { ...s, classIndex, ascendancyId }, s.nodes);
}

/** Spent points: main tree nodes and ascendancy nodes, starts not counted. */
export function pointsOf(model: TreeModel, nodes: Iterable<number>): { main: number; ascendancy: number } {
  let main = 0;
  let ascendancy = 0;
  for (const id of nodes) {
    const n = model.tree.nodes.get(id);
    if (!n || n.kind === 'classStart' || n.kind === 'ascendancyStart') continue;
    if (n.ascendancy) ascendancy++;
    else main++;
  }
  return { main, ascendancy };
}

/** A plan from a class name, an ascendancy name or id, and allocated nodes; unknown nodes drop out. */
export function planFrom(
  model: TreeModel,
  className: string,
  ascendancy: string | null,
  nodes: readonly number[],
): PlanState {
  const byName = findClass(model.tree, className, ascendancy ?? '');
  let classIndex = byName.classIndex;
  let ascendancyId = byName.ascendancyId;
  for (const k of model.compact.classes) {
    const a = k.ascendancies.find((x) => x.id === ascendancy);
    if (a) {
      classIndex = k.index;
      ascendancyId = a.id;
    }
  }
  if (classIndex === null) return { ...EMPTY_PLAN };
  const s: PlanState = { classIndex, ascendancyId, nodes: [] };
  const roots = rootsOf(model, classIndex, ascendancyId);
  const known = [...new Set(nodes)].filter((id) => model.tree.nodes.has(id) && !roots.includes(id));
  return prune(model, s, known);
}

/** Undo and redo around plan states. */
export interface PlanHistory {
  past: PlanState[];
  present: PlanState;
  future: PlanState[];
}

const HISTORY_MAX = 200;

export const startHistory = (present: PlanState): PlanHistory => ({ past: [], present, future: [] });

/** Records a new state; an unchanged state records nothing. */
export function pushHistory(h: PlanHistory, next: PlanState): PlanHistory {
  if (next === h.present) return h;
  return { past: [...h.past, h.present].slice(-HISTORY_MAX), present: next, future: [] };
}

export function undo(h: PlanHistory): PlanHistory {
  const prev = h.past[h.past.length - 1];
  return prev ? { past: h.past.slice(0, -1), present: prev, future: [h.present, ...h.future] } : h;
}

export function redo(h: PlanHistory): PlanHistory {
  const next = h.future[0];
  return next ? { past: [...h.past, h.present], present: next, future: h.future.slice(1) } : h;
}
