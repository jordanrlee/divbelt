import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseTree, pathTo, treeWindow, WINDOW_ASPECT, WINDOW_HALF, WINDOW_HALF_MAX } from '../src/tree';

const tree = parseTree(
  JSON.parse(readFileSync(new URL('./fixtures/tree-witch.json', import.meta.url), 'utf8')),
);
const WITCH_START = 54447;
const PURE_ENERGY = 2254;

describe('tree window', () => {
  it('reads instil recipes of notables', () => {
    expect(tree.nodes.get(94)!.recipe).toEqual(['LiquidEnvy', 'DilutedLiquidGuilt', 'LiquidParanoia']);
    expect(tree.nodes.get(WITCH_START)!.recipe).toBeUndefined();
  });

  it('centres on the target and marks it, with no build', () => {
    const w = treeWindow(tree, PURE_ENERGY)!;
    const t = tree.nodes.get(PURE_ENERGY)!;
    expect([w.cx, w.cy]).toEqual([t.x, t.y]);
    expect(w.halfHeight).toBe(WINDOW_HALF);
    expect(w.halfWidth).toBe(WINDOW_HALF * WINDOW_ASPECT);
    expect(w.nodes.filter((n) => n.state === 'target').map((n) => n.id)).toEqual([PURE_ENERGY]);
    expect(w.nodes.every((n) => n.state === 'target' || n.state === 'free')).toBe(true);
    // the target draws last, so it sits on top
    expect(w.nodes.at(-1)!.id).toBe(PURE_ENERGY);
    expect(w.nodes.some((n) => tree.nodes.get(n.id)!.ascendancy)).toBe(false);
    expect(w.edges.length).toBeGreaterThan(0);
  });

  it('lights the allocated nodes and the path to the target', () => {
    const allocated = new Set([WITCH_START]);
    const path = pathTo(tree, allocated, PURE_ENERGY)!;
    expect(path.at(-1)).toBe(PURE_ENERGY);
    const w = treeWindow(tree, PURE_ENERGY, allocated, path)!;
    const state = new Map(w.nodes.map((n) => [n.id, n.state]));
    for (const id of path.slice(0, -1)) expect(state.get(id)).toBe('path');
    expect(w.edges.filter((e) => e.state === 'path').length).toBe(path.length);
    expect(w.halfHeight).toBeGreaterThanOrEqual(WINDOW_HALF);
    expect(w.halfHeight).toBeLessThanOrEqual(WINDOW_HALF_MAX);
  });

  it('gives nothing for an unknown node', () => {
    expect(treeWindow(tree, 1)).toBeNull();
  });
});
