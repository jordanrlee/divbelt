export * from './window';

/** The passive tree data GGG publishes for tools. */
export const TREE_URL = 'https://raw.githubusercontent.com/grindinggear/poe2-skilltree-export/main/data.json';

export type NodeKind =
  'normal' | 'attribute' | 'notable' | 'keystone' | 'jewel' | 'mastery' | 'classStart' | 'ascendancyStart';

export interface TreeNode {
  id: number;
  name: string;
  /** Art path of the icon, such as "Art/2DArt/SkillIcons/passives/damage.png". */
  icon: string;
  /** Stat lines with the game's link markup removed. */
  stats: string[];
  kind: NodeKind;
  x: number;
  y: number;
  /** Ascendancy id such as "Witch2", or null for the main tree. */
  ascendancy: string | null;
  /** Indexes of the classes that start here; empty elsewhere. */
  classStarts: number[];
  /** Neighbours in both directions. */
  links: number[];
  /** Distilled emotion item names, spaces removed, that instil this notable; absent when none. */
  recipe?: string[];
}

export interface TreeEdge {
  from: number;
  to: number;
  /** The circle the edge follows when it curves; null for a straight line. */
  arc: { cx: number; cy: number; r: number } | null;
}

export interface TreeClass {
  name: string;
  ascendancies: Array<{ id: string; name: string }>;
}

export interface PassiveTree {
  nodes: Map<number, TreeNode>;
  edges: TreeEdge[];
  classes: TreeClass[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
}

export class TreeDataError extends Error {}

/** Removes "[Id|Text]" and "[Text]" link markup from a stat line. */
export const stripMarkup = (s: string): string => s.replace(/\[([^\]|]*\|)?([^\]]*)\]/g, '$2');

interface RawNode {
  skill?: number;
  name?: string;
  icon?: string;
  stats?: string[];
  x?: number;
  y?: number;
  out?: string[];
  in?: string[];
  ascendancyId?: string;
  isNotable?: boolean;
  isKeystone?: boolean;
  isMastery?: boolean;
  isJewelSocket?: boolean;
  isAscendancyStart?: boolean;
  isGenericAttribute?: boolean;
  classStartIndex?: number[];
  recipe?: string[];
}

interface RawTree {
  nodes?: Record<string, RawNode>;
  edges?: Array<{
    from: number | string;
    to: number | string;
    orbit?: number;
    orbitX?: number;
    orbitY?: number;
  }>;
  classes?: Array<{ name?: string; ascendancies?: Array<{ id?: string; name?: string | null }> }>;
  min_x?: number;
  min_y?: number;
  max_x?: number;
  max_y?: number;
}

function kindOf(n: RawNode): NodeKind {
  if (n.classStartIndex?.length) return 'classStart';
  if (n.isAscendancyStart) return 'ascendancyStart';
  if (n.isKeystone) return 'keystone';
  if (n.isNotable) return 'notable';
  if (n.isJewelSocket) return 'jewel';
  if (n.isMastery) return 'mastery';
  if (n.isGenericAttribute) return 'attribute';
  return 'normal';
}

/** Reads GGG's passive tree export; throws TreeDataError when it is not one. */
export function parseTree(json: unknown): PassiveTree {
  const raw = json as RawTree;
  if (!raw || typeof raw !== 'object' || !raw.nodes || !Array.isArray(raw.edges))
    throw new TreeDataError('The passive tree data is not in the expected format.');
  const nodes = new Map<number, TreeNode>();
  for (const [key, n] of Object.entries(raw.nodes)) {
    const id = Number(key);
    if (!Number.isInteger(id) || typeof n.x !== 'number' || typeof n.y !== 'number') continue;
    const links = [...(n.out ?? []), ...(n.in ?? [])].map(Number).filter((x) => Number.isInteger(x));
    nodes.set(id, {
      id,
      name: n.name ?? '',
      icon: n.icon ?? '',
      stats: (n.stats ?? []).map(stripMarkup),
      kind: kindOf(n),
      x: n.x,
      y: n.y,
      ascendancy: n.ascendancyId ?? null,
      classStarts: n.classStartIndex ?? [],
      links: [...new Set(links)],
      ...(Array.isArray(n.recipe) && n.recipe.length
        ? { recipe: n.recipe.filter((r): r is string => typeof r === 'string') }
        : {}),
    });
  }
  const edges: TreeEdge[] = [];
  for (const e of raw.edges) {
    const from = Number(e.from);
    const to = Number(e.to);
    if (!nodes.has(from) || !nodes.has(to)) continue;
    // the export gives the circle's centre and its orbit index; the radius is the distance to the node
    const a = nodes.get(from)!;
    const r =
      typeof e.orbitX === 'number' && typeof e.orbitY === 'number'
        ? Math.hypot(a.x - e.orbitX, a.y - e.orbitY)
        : 0;
    const arc = e.orbit && r > 0 ? { cx: e.orbitX!, cy: e.orbitY!, r } : null;
    edges.push({ from, to, arc });
  }
  const classes = (raw.classes ?? []).map((c) => ({
    name: c.name ?? '',
    ascendancies: (c.ascendancies ?? [])
      .filter((a): a is { id: string; name: string } => !!a.id && !!a.name)
      .map((a) => ({ id: a.id, name: a.name })),
  }));
  return {
    nodes,
    edges,
    classes,
    bounds: { minX: raw.min_x ?? 0, minY: raw.min_y ?? 0, maxX: raw.max_x ?? 0, maxY: raw.max_y ?? 0 },
  };
}

/** The class index and ascendancy id of a class or ascendancy name; nulls when unknown. */
export function findClass(
  tree: PassiveTree,
  className: string,
  ascendancy = '',
): { classIndex: number | null; ascendancyId: string | null } {
  const want = className.trim().toLowerCase();
  const asc = ascendancy.trim().toLowerCase();
  for (let i = 0; i < tree.classes.length; i++) {
    const c = tree.classes[i]!;
    const a = asc ? c.ascendancies.find((x) => x.name.toLowerCase() === asc) : undefined;
    if (a) return { classIndex: i, ascendancyId: a.id };
    if (c.name.toLowerCase() === want) return { classIndex: i, ascendancyId: null };
  }
  return { classIndex: null, ascendancyId: null };
}

/** What a set of allocated nodes holds, by name. */
export interface AllocationSummary {
  /** Allocated nodes the data knows, without class and ascendancy starts. */
  points: number;
  ascendancyPoints: number;
  keystones: string[];
  notables: string[];
  /** Notables of the ascendancy. */
  ascendancyNotables: string[];
  jewelSockets: number;
  /** Allocated ids the data does not know, such as nodes of an older tree. */
  unknown: number;
}

/** Counts and names the allocated nodes; names stay in allocation order. */
export function summarizeAllocation(tree: PassiveTree, allocated: Iterable<number>): AllocationSummary {
  const out: AllocationSummary = {
    points: 0,
    ascendancyPoints: 0,
    keystones: [],
    notables: [],
    ascendancyNotables: [],
    jewelSockets: 0,
    unknown: 0,
  };
  for (const id of new Set(allocated)) {
    const n = tree.nodes.get(id);
    if (!n) {
      out.unknown++;
      continue;
    }
    if (n.kind === 'classStart' || n.kind === 'ascendancyStart') continue;
    if (n.ascendancy) out.ascendancyPoints++;
    else out.points++;
    if (n.kind === 'keystone') out.keystones.push(n.name);
    else if (n.kind === 'notable') (n.ascendancy ? out.ascendancyNotables : out.notables).push(n.name);
    else if (n.kind === 'jewel') out.jewelSockets++;
  }
  return out;
}

/** Nodes whose name or stats hold every word of the query, best name matches first. */
export function searchNodes(tree: PassiveTree, query: string, limit = 200): TreeNode[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const hits: Array<{ node: TreeNode; score: number }> = [];
  for (const node of tree.nodes.values()) {
    if (node.kind === 'classStart' || node.kind === 'ascendancyStart') continue;
    const name = node.name.toLowerCase();
    const text = `${name}\n${node.stats.join('\n').toLowerCase()}`;
    if (!words.every((w) => text.includes(w))) continue;
    const score =
      (words.every((w) => name.includes(w)) ? 2 : 0) +
      (node.kind === 'keystone' || node.kind === 'notable' ? 1 : 0);
    hits.push({ node, score });
  }
  return hits
    .sort((a, b) => b.score - a.score || a.node.name.localeCompare(b.node.name) || a.node.id - b.node.id)
    .slice(0, limit)
    .map((h) => h.node);
}

/** Each stat line of the allocated nodes with how many nodes give it, most common first. */
export function statTotals(
  tree: PassiveTree,
  allocated: Iterable<number>,
): Array<{ stat: string; count: number }> {
  const counts = new Map<string, number>();
  for (const id of allocated)
    for (const s of tree.nodes.get(id)?.stats ?? []) counts.set(s, (counts.get(s) ?? 0) + 1);
  return [...counts.entries()]
    .map(([stat, count]) => ({ stat, count }))
    .sort((a, b) => b.count - a.count || a.stat.localeCompare(b.stat));
}

/**
 * The shortest chain of unallocated nodes that connects `target` to the allocated set, target last;
 * empty when it is allocated, null when no path exists. Paths never cross into another ascendancy.
 */
export function pathTo(tree: PassiveTree, allocated: ReadonlySet<number>, target: number): number[] | null {
  if (allocated.has(target)) return [];
  const goal = tree.nodes.get(target);
  if (!goal) return null;
  const prev = new Map<number, number>();
  const queue = [target];
  const seen = new Set([target]);
  while (queue.length) {
    const id = queue.shift()!;
    for (const next of tree.nodes.get(id)?.links ?? []) {
      if (seen.has(next)) continue;
      const n = tree.nodes.get(next);
      if (!n || n.ascendancy !== goal.ascendancy) continue;
      seen.add(next);
      prev.set(next, id);
      if (allocated.has(next)) {
        const path: number[] = [];
        for (let at = prev.get(next); at !== undefined; at = prev.get(at)) {
          path.push(at);
          if (at === target) break;
        }
        return path;
      }
      if (n.kind === 'classStart' || n.kind === 'ascendancyStart') continue;
      queue.push(next);
    }
  }
  return null;
}

/** Nodes that stay connected to `roots` through allocated nodes; the rest would be lost by a removal. */
export function connectedTo(tree: PassiveTree, allocated: ReadonlySet<number>, roots: number[]): Set<number> {
  const out = new Set<number>();
  const queue = roots.filter((r) => allocated.has(r));
  for (const r of queue) out.add(r);
  while (queue.length) {
    const id = queue.shift()!;
    for (const next of tree.nodes.get(id)?.links ?? []) {
      if (!allocated.has(next) || out.has(next)) continue;
      out.add(next);
      queue.push(next);
    }
  }
  return out;
}
