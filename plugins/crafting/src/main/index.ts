import {
  CraftData,
  fromText,
  newItem,
  type ActionInput,
  type ItemState,
  type Target,
} from '@divbelt/crafting';
import type { PriceIndex } from '@divbelt/economy';
import { definePlugin, type MainContext } from '@divbelt/plugin-api';
import { manifest } from '../shared/manifest';
import { EMPTY_SESSION, type Hovered, type PriceInfo, type Session } from '../shared/types';
import {
  actionStates,
  applyView,
  calcRows,
  catalogView,
  essenceOptions,
  familyOptions,
  oddsView,
  planView,
  priceTable,
  revealPick,
  revealView,
  searchBases,
  snapshot,
} from './service';

const SESSION = 'session';

/** Wires the simulator and calculator methods, the session store and the hover hotkey. */
export function activateCrafting(ctx: MainContext): void {
  const s = ctx.services;
  let craft: Promise<CraftData> | null = null;
  const data = () => {
    craft ??= s.data().then((g) => CraftData.fromGameData(g));
    // a failed load is tried again on the next call
    craft.catch(() => (craft = null));
    return craft;
  };
  const prices = async (): Promise<{ index: PriceIndex | null; error: string | null }> => {
    try {
      return { index: await s.economy.prices(), error: null };
    } catch (err) {
      return { index: null, error: err instanceof Error ? err.message : String(err) };
    }
  };
  const setting = (key: string, fallback: number) => {
    const v = ctx.settings.get()[key];
    return typeof v === 'number' ? v : fallback;
  };

  ctx.handle('catalog', () => catalogView());
  ctx.handle('bases', async (query: string) => searchBases(await data(), query));
  ctx.handle('start', async (base: string, itemLevel?: number) => {
    const cd = await data();
    const b = cd.base(base);
    if (!b) return null;
    return snapshot(cd, newItem(b, itemLevel ?? setting('itemLevel', 82)));
  });
  ctx.handle('paste', async () => {
    const cd = await data();
    const r = fromText(cd, await s.clipboard.readText());
    return { ...r, snapshot: r.state ? snapshot(cd, r.state) : null };
  });
  ctx.handle('view', async (state: ItemState) => snapshot(await data(), state));
  ctx.handle('actions', async (state: ItemState) => actionStates(await data(), state));
  ctx.handle('odds', async (state: ItemState, input: ActionInput, targets?: Target[]) =>
    oddsView(await data(), state, input, targets ?? []),
  );
  ctx.handle('apply', async (state: ItemState, input: ActionInput, seed: number) =>
    applyView(await data(), state, input, seed),
  );
  ctx.handle('revealOptions', async (state: ItemState, omens: string[], seed: number) =>
    revealView(await data(), state, omens, seed),
  );
  ctx.handle('reveal', async (state: ItemState, modId: string, seed: number) =>
    revealPick(await data(), state, modId, seed),
  );
  ctx.handle('families', async (base: string) => familyOptions(await data(), base));
  ctx.handle('essences', async (base: string) => essenceOptions(await data(), base));
  ctx.handle('prices', async (): Promise<PriceInfo> => {
    const { index, error } = await prices();
    return {
      byId: priceTable(index),
      rates: index ? index.snapshot.rates : null,
      unit: s.economy.baseCurrency(),
      error,
    };
  });
  ctx.handle('calc', async (state: ItemState, targets: Target[]) => {
    const [cd, p] = await Promise.all([data(), prices()]);
    return calcRows(cd, state, targets, priceTable(p.index));
  });
  ctx.handle('plan', async (state: ItemState, steps: ActionInput[], targets: Target[], seed: number) => {
    const [cd, p] = await Promise.all([data(), prices()]);
    return planView(cd, state, steps, targets, priceTable(p.index), setting('planRuns', 10000), seed);
  });
  ctx.handle('session', () => ctx.store.get<Session>(SESSION, EMPTY_SESSION));
  ctx.handle('saveSession', (session: Session) => {
    ctx.store.set(SESSION, session);
    ctx.emit('session', session);
  });

  let hovered: Hovered | null = null;
  let counter = 0;
  const publish = (h: Hovered) => {
    if (hovered && h.id < hovered.id) return;
    hovered = h;
    ctx.emit('hovered', h);
  };
  const blank = (id: number, status: Hovered['status'], error: string | null = null): Hovered => ({
    id,
    status,
    error,
    name: null,
    snapshot: null,
    unmatched: [],
  });
  const show = async () => {
    const id = ++counter;
    const text = await s.captureItem({ advanced: true });
    if (!text) {
      publish(blank(id, 'error', 'No item under the cursor. Hover an item, then press the hotkey.'));
      ctx.overlay.open('odds', { id });
      return;
    }
    publish(blank(id, 'loading'));
    ctx.overlay.open('odds', { id });
    try {
      const cd = await data();
      const r = fromText(cd, text);
      const snap = r.state ? snapshot(cd, r.state) : null;
      if (!snap) return publish(blank(id, 'error', r.error ?? 'The item cannot be crafted.'));
      publish({ id, status: 'done', error: null, name: r.name, snapshot: snap, unmatched: r.unmatched });
    } catch (err) {
      ctx.log.error('crafting odds failed', err);
      publish(
        blank(id, 'error', `Game data is missing: ${err instanceof Error ? err.message : String(err)}`),
      );
    }
  };
  ctx.hotkeys.on('odds', () => void show());
  ctx.handle('hovered', () => hovered);
}

export default definePlugin({ manifest, activate: activateCrafting });
