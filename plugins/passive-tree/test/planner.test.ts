import { describe, expect, it } from 'vitest';
import {
  allocate,
  allocatedOf,
  deallocate,
  planFrom,
  pointsOf,
  previewPath,
  pushHistory,
  redo,
  setClass,
  startHistory,
  undo,
} from '../src/shared/planner';
import type { PlanState } from '../src/shared/types';
import { BLOOD_MAGE, BLOOD_MAGE_START, model, PURE_ENERGY, WITCH, WITCH_START } from './helpers';

const m = model();
const witch: PlanState = { classIndex: WITCH, ascendancyId: BLOOD_MAGE, nodes: [] };
const bloodMageNode = () =>
  [...m.tree.nodes.values()].find((n) => n.ascendancy === BLOOD_MAGE && n.kind === 'notable')!.id;

describe('planner', () => {
  it('allocates the shortest path from the class start', () => {
    const preview = previewPath(m, witch, PURE_ENERGY);
    expect(preview.at(-1)).toBe(PURE_ENERGY);
    const s = allocate(m, witch, PURE_ENERGY);
    expect(s.nodes).toEqual(preview);
    expect(allocatedOf(m, s).has(WITCH_START)).toBe(true);
    expect(pointsOf(m, allocatedOf(m, s))).toEqual({ main: preview.length, ascendancy: 0 });
    // already allocated, start nodes and unknown nodes add nothing
    expect(allocate(m, s, PURE_ENERGY)).toBe(s);
    expect(allocate(m, s, WITCH_START)).toBe(s);
    expect(allocate(m, s, 999_999_999)).toBe(s);
    expect(allocate(m, { classIndex: null, ascendancyId: null, nodes: [] }, PURE_ENERGY).nodes).toEqual([]);
  });

  it('allocates ascendancy nodes only in the chosen ascendancy', () => {
    const target = bloodMageNode();
    const s = allocate(m, witch, target);
    expect(s.nodes.at(-1)).toBe(target);
    expect(pointsOf(m, s.nodes).ascendancy).toBe(s.nodes.length);
    expect(allocate(m, { ...witch, ascendancyId: null }, target).nodes).toEqual([]);
  });

  it('removes a node and every node that loses its link', () => {
    const s = allocate(m, witch, PURE_ENERGY);
    expect(s.nodes.length).toBeGreaterThan(1);
    expect(deallocate(m, s, s.nodes[0]!).nodes).toEqual([]);
    expect(deallocate(m, s, PURE_ENERGY).nodes).toEqual(s.nodes.slice(0, -1));
    expect(deallocate(m, s, WITCH_START)).toBe(s);
  });

  it('keeps linked nodes on a class or ascendancy change', () => {
    const s = allocate(m, allocate(m, witch, PURE_ENERGY), bloodMageNode());
    const noAsc = setClass(m, s, WITCH, null);
    expect(noAsc.nodes.every((id) => !m.tree.nodes.get(id)!.ascendancy)).toBe(true);
    expect(noAsc.nodes).toContain(PURE_ENERGY);
    const other = m.playable.find((k) => k.index !== WITCH && k.start !== WITCH_START)!;
    const moved = setClass(m, s, other.index, other.ascendancies[0]!.id);
    expect(moved.classIndex).toBe(other.index);
    expect(moved.nodes).toEqual([]);
    expect(setClass(m, s, WITCH, BLOOD_MAGE)).toBe(s);
  });

  it('builds a plan from names and drops unknown or unlinked nodes', () => {
    const s = allocate(m, witch, PURE_ENERGY);
    const fromNames = planFrom(m, 'Witch', 'Blood Mage', [...s.nodes, 999_999_999, WITCH_START]);
    expect(fromNames).toMatchObject({ classIndex: WITCH, ascendancyId: BLOOD_MAGE });
    expect([...fromNames.nodes].sort()).toEqual([...s.nodes].sort());
    expect(planFrom(m, 'Witch', BLOOD_MAGE, []).ascendancyId).toBe(BLOOD_MAGE);
    expect(planFrom(m, 'Witch', null, [PURE_ENERGY]).nodes).toEqual([]);
    expect(planFrom(m, 'Nobody', null, [1]).classIndex).toBeNull();
    expect(allocatedOf(m, planFrom(m, 'Witch', 'Blood Mage', [])).has(BLOOD_MAGE_START)).toBe(true);
  });

  it('undoes and redoes changes', () => {
    let h = startHistory(witch);
    const a = allocate(m, witch, PURE_ENERGY);
    h = pushHistory(h, a);
    expect(pushHistory(h, a)).toBe(h);
    h = pushHistory(h, deallocate(m, a, PURE_ENERGY));
    h = undo(h);
    expect(h.present).toBe(a);
    h = undo(h);
    expect(h.present).toBe(witch);
    expect(undo(h)).toBe(h);
    h = redo(h);
    expect(h.present).toBe(a);
    h = pushHistory(h, witch);
    expect(h.future).toEqual([]);
    expect(redo(h)).toBe(h);
  });
});
