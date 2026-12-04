import { parseTree, TreeDataError, type PassiveTree, type TreeNode } from '@divbelt/tree';
import type { CompactClass, CompactEdge, CompactNode, CompactTree } from './types';

interface RawFlags {
  hideConnection?: boolean;
}

/** The start node of an ascendancy; an id with a letter suffix such as "Witch3b" shares its base's start. */
function ascendancyStart(tree: PassiveTree, id: string): number | null {
  for (const want of [id, id.replace(/[a-z]+$/, '')])
    for (const n of tree.nodes.values())
      if (n.kind === 'ascendancyStart' && n.ascendancy === want) return n.id;
  return null;
}

function classStart(tree: PassiveTree, index: number): number | null {
  for (const n of tree.nodes.values())
    if (n.kind === 'classStart' && n.classStarts.includes(index)) return n.id;
  return null;
}

/** Edges worth drawing: the ones inside one area, not the jumps from a class start to its ascendancies. */
function drawable(a: TreeNode, b: TreeNode, hidden: ReadonlySet<number>): boolean {
  return a.ascendancy === b.ascendancy && !hidden.has(a.id) && !hidden.has(b.id);
}

/** Turns GGG's tree export into the compact shape; throws TreeDataError when it is not one. */
export function compactTree(raw: unknown, version: string, fetchedAt: number): CompactTree {
  const tree = parseTree(raw);
  if (tree.nodes.size === 0) throw new TreeDataError('The passive tree data has no nodes.');
  const rawNodes = (raw as { nodes: Record<string, RawFlags> }).nodes;
  const hidden = new Set(
    Object.entries(rawNodes)
      .filter(([, n]) => n && n.hideConnection)
      .map(([k]) => Number(k)),
  );
  const icons: string[] = [];
  const iconIndex = new Map<string, number>();
  const nodes: CompactNode[] = [];
  for (const n of tree.nodes.values()) {
    let icon = -1;
    if (n.icon) {
      icon = iconIndex.get(n.icon) ?? icons.length;
      if (icon === icons.length) {
        icons.push(n.icon);
        iconIndex.set(n.icon, icon);
      }
    }
    nodes.push({
      id: n.id,
      x: n.x,
      y: n.y,
      kind: n.kind,
      name: n.name,
      stats: n.stats,
      asc: n.ascendancy,
      links: n.links,
      icon,
    });
  }
  const edges: CompactEdge[] = [];
  for (const e of tree.edges) {
    const a = tree.nodes.get(e.from)!;
    const b = tree.nodes.get(e.to)!;
    if (!drawable(a, b, hidden)) continue;
    edges.push({ from: e.from, to: e.to, arc: e.arc });
  }
  const classes: CompactClass[] = tree.classes.map((c, index) => ({
    index,
    name: c.name,
    start: classStart(tree, index),
    ascendancies: c.ascendancies.map((a) => ({ id: a.id, name: a.name, start: ascendancyStart(tree, a.id) })),
  }));
  return { version, fetchedAt, bounds: tree.bounds, classes, nodes, edges, icons };
}

/** The tree the UI works with: the shared tree model plus the compact extras. */
export interface TreeModel {
  compact: CompactTree;
  tree: PassiveTree;
  /** Classes a character can play: those with at least one ascendancy and a start node. */
  playable: CompactClass[];
}

/** Rebuilds the shared tree model from the compact shape. */
export function treeModel(c: CompactTree): TreeModel {
  const byId = new Map(c.nodes.map((n) => [n.id, n]));
  const nodes = new Map<number, TreeNode>();
  for (const n of c.nodes)
    nodes.set(n.id, {
      id: n.id,
      name: n.name,
      icon: c.icons[n.icon] ?? '',
      stats: n.stats,
      kind: n.kind,
      x: n.x,
      y: n.y,
      ascendancy: n.asc,
      classStarts:
        n.kind === 'classStart' ? c.classes.filter((k) => k.start === n.id).map((k) => k.index) : [],
      links: n.links.filter((l) => byId.has(l)),
    });
  const tree: PassiveTree = {
    nodes,
    edges: c.edges,
    classes: c.classes.map((k) => ({
      name: k.name,
      ascendancies: k.ascendancies.map((a) => ({ id: a.id, name: a.name })),
    })),
    bounds: c.bounds,
  };
  const playable = c.classes.filter((k) => k.start !== null && k.ascendancies.length > 0);
  return { compact: c, tree, playable };
}

/** The class and ascendancy start nodes a plan always holds. */
export function rootsOf(model: TreeModel, classIndex: number | null, ascendancyId: string | null): number[] {
  const cls = model.compact.classes.find((k) => k.index === classIndex);
  if (!cls || cls.start === null) return [];
  const asc = cls.ascendancies.find((a) => a.id === ascendancyId);
  return typeof asc?.start === 'number' ? [cls.start, asc.start] : [cls.start];
}

/** The ascendancy area a plan uses: a suffixed id such as "Witch3b" uses its base's nodes. */
export function ascendancyArea(model: TreeModel, ascendancyId: string | null): string | null {
  if (!ascendancyId) return null;
  for (const cls of model.compact.classes) {
    const a = cls.ascendancies.find((x) => x.id === ascendancyId);
    if (typeof a?.start === 'number') return model.tree.nodes.get(a.start)?.ascendancy ?? null;
  }
  return null;
}
