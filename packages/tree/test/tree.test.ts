import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  connectedTo,
  findClass,
  parseTree,
  pathTo,
  searchNodes,
  statTotals,
  stripMarkup,
  summarizeAllocation,
  TreeDataError,
} from '../src/tree';

// cut from GGG's poe2-skilltree-export: 12 steps around the Witch start, every class start, the Blood Mage
const tree = parseTree(
  JSON.parse(readFileSync(new URL('./fixtures/tree-witch.json', import.meta.url), 'utf8')),
);
const WITCH_START = 54447;

describe('passive tree data', () => {
  it('reads nodes, links, curved edges and classes', () => {
    expect(tree.nodes.size).toBe(438);
    const start = tree.nodes.get(WITCH_START)!;
    expect(start).toMatchObject({ kind: 'classStart', name: 'WITCH', ascendancy: null });
    expect(start.links.sort()).toEqual([4739, 44871, 59822].sort());
    expect(tree.edges.some((e) => e.arc !== null)).toBe(true);
    // an arc's radius reaches both of its nodes
    for (const e of tree.edges.filter((x) => x.arc)) {
      const [a, b] = [tree.nodes.get(e.from)!, tree.nodes.get(e.to)!];
      expect(Math.hypot(b.x - e.arc!.cx, b.y - e.arc!.cy)).toBeCloseTo(e.arc!.r, 0);
      expect(e.arc!.r).toBeGreaterThan(50);
      expect(Math.hypot(a.x - e.arc!.cx, a.y - e.arc!.cy)).toBeCloseTo(e.arc!.r, 6);
    }
    expect(tree.edges.every((e) => tree.nodes.has(e.from) && tree.nodes.has(e.to))).toBe(true);
    expect(tree.nodes.get(2254)).toMatchObject({
      name: 'Pure Energy',
      kind: 'notable',
      stats: ['30% increased maximum Energy Shield', '+10 to Intelligence'],
    });
    expect([...tree.nodes.values()].filter((n) => n.ascendancy === 'Witch2').length).toBe(18);
  });

  it('removes link markup and rejects data in another format', () => {
    expect(stripMarkup('[Minion|Minions] deal 10% increased [Chaos] Damage')).toBe(
      'Minions deal 10% increased Chaos Damage',
    );
    expect(() => parseTree({ nodes: {} })).toThrow(TreeDataError);
    expect(() => parseTree(null)).toThrow(TreeDataError);
  });

  it('finds classes and ascendancies by name', () => {
    expect(findClass(tree, 'Witch')).toEqual({ classIndex: 1, ascendancyId: null });
    expect(findClass(tree, 'Witch', 'Blood Mage')).toEqual({ classIndex: 1, ascendancyId: 'Witch2' });
    expect(findClass(tree, 'Nobody')).toEqual({ classIndex: null, ascendancyId: null });
  });

  it('searches names and stats with every word', () => {
    const hits = searchNodes(tree, 'energy shield');
    expect(hits.length).toBeGreaterThan(3);
    expect(hits.every((n) => `${n.name} ${n.stats.join(' ')}`.toLowerCase().includes('energy shield'))).toBe(
      true,
    );
    expect(searchNodes(tree, 'pure energy')[0]?.id).toBe(2254);
    expect(searchNodes(tree, '   ')).toEqual([]);
  });

  it('sums the stats of allocated nodes', () => {
    const totals = statTotals(tree, [2254, 116, 999999]);
    expect(totals).toContainEqual({ stat: '30% increased maximum Energy Shield', count: 1 });
    expect(totals).toHaveLength(5);
  });

  it('finds the shortest path of new nodes to a target and what stays connected', () => {
    const allocated = new Set([WITCH_START]);
    const path = pathTo(tree, allocated, 2254)!;
    expect(path.length).toBeGreaterThan(0);
    expect(path[path.length - 1]).toBe(2254);
    // each step links to the one before it, and the first links to the allocated start
    const chain = [WITCH_START, ...path];
    for (let i = 1; i < chain.length; i++) expect(tree.nodes.get(chain[i]!)!.links).toContain(chain[i - 1]);
    expect(pathTo(tree, allocated, WITCH_START)).toEqual([]);
    expect(pathTo(tree, allocated, 123456789)).toBeNull();
    const all = new Set([WITCH_START, ...path]);
    expect(connectedTo(tree, all, [WITCH_START]).size).toBe(all.size);
    const cut = new Set([WITCH_START, ...path.slice(1)]);
    expect(connectedTo(tree, cut, [WITCH_START]).has(2254)).toBe(path.length === 1);
  });

  it('keeps paths out of an ascendancy unless the target is in it', () => {
    const ascStart = [...tree.nodes.values()].find(
      (n) => n.kind === 'ascendancyStart' && n.ascendancy === 'Witch2',
    )!;
    const notable = [...tree.nodes.values()].find((n) => n.ascendancy === 'Witch2' && n.kind === 'notable')!;
    const path = pathTo(tree, new Set([ascStart.id]), notable.id);
    expect(path?.every((id) => tree.nodes.get(id)!.ascendancy === 'Witch2')).toBe(true);
    expect(pathTo(tree, new Set([WITCH_START]), notable.id)).toBeNull();
  });
});

describe('allocation summary', () => {
  it('counts points and names keystones and notables, apart from the ascendancy', () => {
    const asc = [...tree.nodes.values()].filter((n) => n.ascendancy === 'Witch2');
    const ascNotable = asc.find((n) => n.kind === 'notable')!;
    const ascStart = asc.find((n) => n.kind === 'ascendancyStart')!;
    const s = summarizeAllocation(tree, [WITCH_START, 2254, 2254, ascStart.id, ascNotable.id, 999_999]);
    expect(s).toMatchObject({ points: 1, ascendancyPoints: 1, jewelSockets: 0, unknown: 1 });
    expect(s.notables).toEqual(['Pure Energy']);
    expect(s.ascendancyNotables).toEqual([ascNotable.name]);
    expect(s.keystones).toEqual([]);
  });
});
