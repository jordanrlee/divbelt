import { pathTo } from '@divbelt/tree';
import { describe, expect, it } from 'vitest';
import { ascendancyArea, compactTree, rootsOf } from '../src/shared/compact';
import {
  BLOOD_MAGE,
  BLOOD_MAGE_START,
  compact,
  model,
  PURE_ENERGY,
  raw,
  WITCH,
  WITCH_START,
} from './helpers';

describe('compact tree', () => {
  it('keeps every node with its drawing and search fields', () => {
    const c = compact();
    expect(c.version).toBe('v1');
    expect(c.fetchedAt).toBe(1_000);
    expect(c.nodes).toHaveLength(438);
    const pure = c.nodes.find((n) => n.id === PURE_ENERGY)!;
    expect(pure).toMatchObject({ name: 'Pure Energy', kind: 'notable', asc: null });
    expect(pure.stats).toContain('30% increased maximum Energy Shield');
    expect(c.icons[pure.icon]).toBe('Art/2DArt/SkillIcons/passives/deepwisdom.png');
    // icon paths are stored once
    expect(new Set(c.icons).size).toBe(c.icons.length);
  });

  it('turns orbit edges into arcs with the real radius', () => {
    const c = compact();
    const byId = new Map(c.nodes.map((n) => [n.id, n]));
    const arcs = c.edges.filter((e) => e.arc);
    expect(arcs.length).toBeGreaterThan(10);
    for (const e of arcs) {
      const { cx, cy, r } = e.arc!;
      const a = byId.get(e.from)!;
      const b = byId.get(e.to)!;
      expect(Math.hypot(a.x - cx, a.y - cy)).toBeCloseTo(r, 3);
      expect(Math.abs(Math.hypot(b.x - cx, b.y - cy) - r)).toBeLessThan(r * 0.02 + 1);
    }
  });

  it('drops the long jumps from a class start to its ascendancy', () => {
    const c = compact();
    const byId = new Map(c.nodes.map((n) => [n.id, n]));
    expect(c.edges.every((e) => byId.get(e.from)!.asc === byId.get(e.to)!.asc)).toBe(true);
    expect(c.edges.some((e) => e.from === WITCH_START && e.to === BLOOD_MAGE_START)).toBe(false);
    // the link stays for paths and connection checks
    expect(byId.get(WITCH_START)!.links).toContain(BLOOD_MAGE_START);
  });

  it('gives each class and ascendancy its start node', () => {
    const c = compact();
    const witch = c.classes[WITCH]!;
    expect(witch).toMatchObject({ index: WITCH, name: 'Witch', start: WITCH_START });
    expect(witch.ascendancies.find((a) => a.id === BLOOD_MAGE)?.start).toBe(BLOOD_MAGE_START);
    const m = model();
    expect(m.playable.map((k) => k.name)).toContain('Witch');
    expect(m.playable.every((k) => k.ascendancies.length > 0)).toBe(true);
    expect(rootsOf(m, WITCH, BLOOD_MAGE)).toEqual([WITCH_START, BLOOD_MAGE_START]);
    expect(rootsOf(m, WITCH, null)).toEqual([WITCH_START]);
    expect(rootsOf(m, null, null)).toEqual([]);
    expect(ascendancyArea(m, BLOOD_MAGE)).toBe(BLOOD_MAGE);
    expect(ascendancyArea(m, null)).toBeNull();
  });

  it('rebuilds a tree model the shared path search works on', () => {
    const m = model();
    expect(m.tree.nodes.get(WITCH_START)!.classStarts).toContain(WITCH);
    const path = pathTo(m.tree, new Set([WITCH_START]), PURE_ENERGY);
    expect(path?.at(-1)).toBe(PURE_ENERGY);
  });

  it('rejects data in another format', () => {
    expect(() => compactTree({ nodes: {} }, 'x', 0)).toThrow();
    expect(() => compactTree({ nodes: {}, edges: [] }, 'x', 0)).toThrow();
    expect(() => compactTree('nope', 'x', 0)).toThrow();
    expect(() => compactTree(raw(), 'x', 0)).not.toThrow();
  });
});
