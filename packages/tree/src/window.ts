import type { NodeKind, PassiveTree, TreeEdge } from './tree';

export type WindowState = 'target' | 'allocated' | 'path' | 'free';

export interface WindowNode {
  id: number;
  x: number;
  y: number;
  kind: NodeKind;
  name: string;
  state: WindowState;
}

export interface WindowEdge {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  arc: TreeEdge['arc'];
  state: Exclude<WindowState, 'target'>;
}

/** A rectangle of the main tree around a node, ready to draw. */
export interface TreeWindow {
  cx: number;
  cy: number;
  halfWidth: number;
  halfHeight: number;
  nodes: WindowNode[];
  edges: WindowEdge[];
}

/** Width over height of the tree window. */
export const WINDOW_ASPECT = 2.4;
/** Half the height of the window in tree units when no path widens it. */
export const WINDOW_HALF = 900;
/** Half the height the window grows to at most to show more of a path; longer paths leave the picture. */
export const WINDOW_HALF_MAX = 1500;
const WINDOW_PAD = 260;

/** The part of the main tree around a target, with allocated nodes and the path to the target marked. */
export function treeWindow(
  tree: PassiveTree,
  target: number,
  allocated: ReadonlySet<number> = new Set(),
  path: readonly number[] = [],
): TreeWindow | null {
  const t = tree.nodes.get(target);
  if (!t) return null;
  let half = WINDOW_HALF;
  for (const id of path) {
    const p = tree.nodes.get(id);
    if (!p) continue;
    half = Math.max(half, Math.abs(p.y - t.y) + WINDOW_PAD, Math.abs(p.x - t.x) / WINDOW_ASPECT + WINDOW_PAD);
  }
  half = Math.min(WINDOW_HALF_MAX, half);
  const halfWidth = half * WINDOW_ASPECT;
  const onPath = new Set(path);
  const stateOf = (id: number): WindowState =>
    id === target ? 'target' : onPath.has(id) ? 'path' : allocated.has(id) ? 'allocated' : 'free';
  // nodes well past the sides are kept, so a wider drawing area than the window still fills
  const inside = (x: number, y: number, pad: number) =>
    Math.abs(x - t.x) <= halfWidth * 2 + pad && Math.abs(y - t.y) <= half + pad;
  const nodes: WindowNode[] = [];
  const shown = new Set<number>();
  for (const n of tree.nodes.values()) {
    if (n.ascendancy || n.kind === 'mastery' || n.kind === 'ascendancyStart') continue;
    if (!inside(n.x, n.y, 200)) continue;
    shown.add(n.id);
    nodes.push({ id: n.id, x: n.x, y: n.y, kind: n.kind, name: n.name.trim(), state: stateOf(n.id) });
  }
  const edges: WindowEdge[] = [];
  for (const e of tree.edges) {
    if (!shown.has(e.from) && !shown.has(e.to)) continue;
    const a = tree.nodes.get(e.from);
    const b = tree.nodes.get(e.to);
    if (!a || !b || a.ascendancy || b.ascendancy) continue;
    if (a.kind === 'mastery' || b.kind === 'mastery') continue;
    const sa = stateOf(a.id);
    const sb = stateOf(b.id);
    const lit = (s: WindowState) => s !== 'free';
    const state: WindowEdge['state'] =
      sa === 'allocated' && sb === 'allocated' ? 'allocated' : lit(sa) && lit(sb) ? 'path' : 'free';
    edges.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, arc: e.arc, state });
  }
  // drawn last means drawn on top
  const order: Record<WindowState, number> = { free: 0, allocated: 1, path: 2, target: 3 };
  nodes.sort((a, b) => order[a.state] - order[b.state]);
  edges.sort((a, b) => order[a.state] - order[b.state]);
  return { cx: t.x, cy: t.y, halfWidth, halfHeight: half, nodes, edges };
}
