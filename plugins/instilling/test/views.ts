import type { EmotionView, InstillingState, RecipeView } from '../src/shared/types';
import { fixtureSnapshot, keysByShort } from './helpers';

export const snap = fixtureSnapshot();
export const k = keysByShort(snap);
export const paragon = snap.notables.find((n) => n.name === 'Paragon')!;
export const chrono = snap.notables.find((n) => n.name === 'Chronomancy')!;

export const emotionViews = (owned: Record<string, number> = {}): EmotionView[] =>
  snap.emotions.map((e) => ({
    ...e,
    owned: owned[e.key] ?? 0,
    icon: null,
    price: e.short === 'Ire' ? { amount: '1', unit: 'exalted', value: 1 } : null,
  }));

export const recipeViews = (): RecipeView[] => [
  {
    id: 'a',
    notable: paragon.hash,
    name: 'Paragon',
    lines: paragon.lines,
    emotions: [k.Ire!, k.Ire!, k.Envy!],
    status: 'ready',
    missing: [],
    upgrades: 0,
    cost: { amount: '7', unit: 'exalted', value: 7 },
    missingCost: null,
    stale: false,
    onBuild: true,
  },
  {
    id: 'b',
    notable: chrono.hash,
    name: 'Chronomancy',
    lines: chrono.lines,
    emotions: [k.Fear!, k.Fear!, k.Melancholy!],
    status: 'missing',
    missing: [
      { key: k.Fear!, count: 2 },
      { key: k.Melancholy!, count: 1 },
    ],
    upgrades: 0,
    cost: null,
    missingCost: { amount: '2', unit: 'divine', value: 2 },
    stale: false,
    onBuild: false,
  },
];

export const stateView = (over: Partial<InstillingState> = {}): InstillingState => ({
  problem: null,
  loading: false,
  version: '7',
  emotions: emotionViews({ [k.Ire!]: 2, [k.Envy!]: 1 }),
  recipes: recipeViews(),
  prices: { league: 'Test league', fetchedAt: 5, problem: null },
  useBench: true,
  ownedValue: { amount: '7', unit: 'exalted', value: 7 },
  buildAnointments: ['Paragon'],
  ...over,
});
