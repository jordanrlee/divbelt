import { describe, expect, it } from 'vitest';
import { kvStore, openDb } from '@divbelt/storage';
import { PlanStore } from '../src/main/plans';
import { NAME_MAX } from '../src/shared/types';

function setup() {
  let n = 0;
  let now = 100;
  const store = kvStore(openDb(':memory:'), 'passive-tree');
  const plans = new PlanStore(
    store,
    () => `p${++n}`,
    () => now++,
  );
  return { plans, store };
}

const input = { className: 'Witch', ascendancyId: 'Witch2', nodes: [1, 2, 2, 3] };

describe('PlanStore', () => {
  it('saves plans with default names and lists the last edited first', () => {
    const { plans } = setup();
    const a = plans.save(input)!;
    const b = plans.save({ ...input, name: '  Leveling   tree ' })!;
    expect(a).toMatchObject({
      id: 'p1',
      name: 'Plan 1',
      className: 'Witch',
      ascendancyId: 'Witch2',
      nodes: [1, 2, 3],
    });
    expect(b.name).toBe('Leveling tree');
    expect(plans.save(input)!.name).toBe('Plan 3');
    expect(plans.list().map((p) => p.id)).toEqual(['p3', 'p2', 'p1']);
  });

  it('overwrites a saved plan and refuses an unknown one or bad input', () => {
    const { plans } = setup();
    const a = plans.save({ ...input, name: 'Main' })!;
    const b = plans.save({ className: 'Witch', ascendancyId: null, nodes: [9] }, a.id)!;
    expect(b).toMatchObject({
      id: a.id,
      name: 'Main',
      ascendancyId: null,
      nodes: [9],
      createdAt: a.createdAt,
    });
    expect(b.updatedAt).toBeGreaterThan(a.updatedAt);
    expect(plans.save(input, 'nope')).toBeNull();
    expect(plans.save({ ...input, className: '' })).toBeNull();
    expect(plans.list()).toHaveLength(1);
  });

  it('renames and deletes', () => {
    const { plans } = setup();
    const a = plans.save(input)!;
    expect(plans.rename(a.id, 'x'.repeat(NAME_MAX + 10))).toBe(true);
    expect(plans.list()[0]!.name).toHaveLength(NAME_MAX);
    expect(plans.rename(a.id, '   ')).toBe(false);
    expect(plans.rename('nope', 'Name')).toBe(false);
    expect(plans.remove('nope')).toBe(false);
    expect(plans.remove(a.id)).toBe(true);
    expect(plans.list()).toEqual([]);
  });

  it('skips broken records and keeps a clean draft', () => {
    const { plans, store } = setup();
    store.set('plans', [{ id: 'ok', className: 'Witch', nodes: [1, 'x'] }, null, { id: 3 }]);
    expect(plans.list()).toEqual([
      {
        id: 'ok',
        name: 'Plan',
        className: 'Witch',
        ascendancyId: null,
        nodes: [1],
        createdAt: 0,
        updatedAt: 0,
      },
    ]);
    expect(plans.draft()).toBeNull();
    plans.setDraft({ classIndex: 1, ascendancyId: 'Witch2', nodes: [4, 4, 5], planId: 'ok' });
    expect(plans.draft()).toEqual({ classIndex: 1, ascendancyId: 'Witch2', nodes: [4, 5], planId: 'ok' });
  });
});
