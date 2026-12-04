import { fromText, newItem, type ActionInput, type ItemState, type Target } from '@divbelt/crafting';
import { installFakeBridge } from '@divbelt/ui/testing';
import { vi } from 'vitest';
import {
  actionStates,
  applyView,
  calcRows,
  catalogView,
  essenceOptions,
  familyOptions,
  oddsView,
  planView,
  revealPick,
  revealView,
  searchBases,
  snapshot,
} from '../src/main/service';
import { EMPTY_SESSION, type Hovered, type Session } from '../src/shared/types';
import advanced from '../../../packages/crafting/test/fixtures/rare-ring-advanced.txt?raw';
import { craft } from './data';

const PRICES = { exalt: 0.0025, transmute: 0.0003, reveal: 0 } as Record<string, number | null>;

/** A fake bridge whose plugin methods run the real service on the fixture data. */
export function craftingBridge(opts: { session?: Partial<Session>; hovered?: Hovered | null } = {}) {
  const saved: Session[] = [];
  const methods = {
    catalog: () => catalogView(),
    session: () => ({ ...EMPTY_SESSION, ...opts.session }),
    saveSession: vi.fn((s: Session) => void saved.push(s)),
    bases: (q: string) => searchBases(craft, q),
    start: (base: string, level: number) => snapshot(craft, newItem(craft.base(base)!, level)),
    paste: () => {
      const r = fromText(craft, advanced);
      return { ...r, snapshot: r.state ? snapshot(craft, r.state) : null };
    },
    view: (s: ItemState) => snapshot(craft, s),
    actions: (s: ItemState) => actionStates(craft, s),
    families: (base: string) => familyOptions(craft, base),
    essences: (base: string) => essenceOptions(craft, base),
    odds: (s: ItemState, input: ActionInput, targets?: Target[]) => oddsView(craft, s, input, targets ?? []),
    apply: (s: ItemState, input: ActionInput, seed: number) => applyView(craft, s, input, seed),
    revealOptions: (s: ItemState, omens: string[], seed: number) => revealView(craft, s, omens, seed),
    reveal: (s: ItemState, id: string, seed: number) => revealPick(craft, s, id, seed),
    prices: () => ({ byId: PRICES, rates: { exalted: 400, chaos: 100 }, unit: 'auto', error: null }),
    calc: (s: ItemState, t: Target[]) => calcRows(craft, s, t, PRICES),
    plan: (s: ItemState, steps: ActionInput[], t: Target[], seed: number) =>
      planView(craft, s, steps, t, PRICES, 500, seed),
    hovered: () => opts.hovered ?? null,
  };
  const bridge = installFakeBridge({ 'settings:get': () => ({}) }, methods);
  return { bridge, saved, methods };
}

export const ring = (level = 1): ItemState => newItem(craft.base('Iron Ring')!, level);
