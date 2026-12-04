import type { AugmentsState, AugmentView, Plan } from '../src/shared/types';
import { viewsFor } from './helpers';

const price = (amount: string, value: number) => ({ amount, unit: 'exalted' as const, value });

/** Body armour views with prices on the two desert runes. */
export const armourViews = (): AugmentView[] =>
  viewsFor('Body Armour').map((v) =>
    v.key === 'RuneFire'
      ? { ...v, price: price('2', 2) }
      : v.key === 'RuneFireGreater'
        ? { ...v, price: price('10', 10) }
        : v,
  );

export const view = (key: string): AugmentView => armourViews().find((v) => v.key === key)!;

export const stateView = (over: Partial<AugmentsState> = {}, plan: Partial<Plan> = {}): AugmentsState => {
  const p: Plan = { slot: 'Body Armour', sockets: ['RuneFire', null], item: null, compare: [], ...plan };
  const views = armourViews();
  return {
    problem: null,
    loading: false,
    version: '7',
    plan: p,
    augments: views,
    sockets: p.sockets.map((k) => (k ? (views.find((v) => v.key === k) ?? null) : null)),
    compare: p.compare.map((k) => views.find((v) => v.key === k)!),
    totals: {
      lines: ['+14% to Fire Resistance'],
      bonded: ['+20 to maximum Life'],
      cost: price('2', 2),
      unpriced: 0,
      filled: p.sockets.filter(Boolean).length,
    },
    warnings: [],
    notice: null,
    lookup: null,
    prices: { league: 'Test league', fetchedAt: 5, problem: null },
    settings: { showBonded: true, sort: 'level', maxLevel: 100 },
    ...over,
  };
};
