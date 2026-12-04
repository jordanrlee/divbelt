import { randomUUID } from 'node:crypto';
import type { PriceIndex } from '@divbelt/economy';
import { definePlugin, type MainContext } from '@divbelt/plugin-api';
import { manifest } from '../shared/manifest';
import { addRow, clampCount, newestFirst, parseItems, splitItemTexts, totals } from '../shared/scan';
import {
  DEFAULT_SETTINGS,
  type BuildGearView,
  type InventorySettings,
  type LastAdd,
  type Rates,
  type ScanItem,
  type ScanView,
  type Snapshot,
  type SnapshotSummary,
  type StashTab,
  type StashView,
} from '../shared/types';
import { buildRowPrefix, gearRows, scanItemsOf } from './gear';
import { priceOf, rowFromText } from './price';
import { rowFromStashItem, stashItems, stashTabs } from './stash';
import { MIGRATIONS, SnapshotStore } from './snapshots';

const PANEL = 'panel';
const SCAN_KEY = 'scan';
const NO_ITEM = 'No item under the cursor. Hover an item, then press the hotkey.';

interface StoredScan {
  items: ScanItem[];
  /** The price snapshot the rows were priced with, as league and fetch time. */
  pricedWith: string | null;
}

const readSettings = (ctx: MainContext): InventorySettings => {
  const v = ctx.settings.get();
  return {
    mergeStacks: typeof v.mergeStacks === 'boolean' ? v.mergeStacks : DEFAULT_SETTINGS.mergeStacks,
    openOnAdd: typeof v.openOnAdd === 'boolean' ? v.openOnAdd : DEFAULT_SETTINGS.openOnAdd,
    panelItems: typeof v.panelItems === 'number' ? v.panelItems : DEFAULT_SETTINGS.panelItems,
  };
};

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** Wires the scan, the price lookups, the snapshots and the hotkeys to a plugin context. */
export function wire(ctx: MainContext, now: () => number = Date.now, newId: () => string = randomUUID): void {
  const s = ctx.services;
  const snapshots = new SnapshotStore(ctx.db);
  const stored = ctx.store.get<Partial<StoredScan> | null>(SCAN_KEY, null);
  let scan: StoredScan = {
    items: parseItems(stored?.items),
    pricedWith: typeof stored?.pricedWith === 'string' ? stored.pricedWith : null,
  };
  let index: PriceIndex | null = null;
  let priceError: string | null = null;
  let last: LastAdd | null = null;
  let capturing = false;

  const save = () => ctx.store.set(SCAN_KEY, scan);
  const changed = () => {
    save();
    ctx.emit('scan');
    ctx.emit('gear');
  };
  const tag = (p: PriceIndex) => `${p.snapshot.league}@${p.snapshot.fetchedAt}`;

  /** Loads prices and reprices every row when they changed; a failure keeps the last prices. */
  const loadPrices = async (): Promise<PriceIndex | null> => {
    try {
      index = await s.economy.prices();
      priceError = null;
    } catch (err) {
      priceError = errorText(err);
      return index;
    }
    if (scan.pricedWith !== tag(index)) {
      const p = index;
      scan = { items: scan.items.map((it) => ({ ...it, unit: priceOf(it, p) })), pricedWith: tag(p) };
      save();
    }
    return index;
  };

  const rates = (): Rates => index?.snapshot.rates ?? { exalted: 0, chaos: 0 };
  const league = () => index?.snapshot.league ?? s.economy.league();

  const view = async (): Promise<ScanView> => {
    await loadPrices();
    const st = s.economy.status();
    const t = totals(scan.items);
    return {
      items: newestFirst(scan.items),
      ...t,
      league: league(),
      unit: s.economy.baseCurrency(),
      rates: rates(),
      prices: {
        fetchedAt: index?.snapshot.fetchedAt ?? null,
        stale: index ? st.stale : true,
        error: priceError ?? st.error,
      },
      last,
    };
  };

  const report = (r: LastAdd) => {
    last = r;
    ctx.emit('scan');
    return r;
  };

  /** Adds every item in the text; returns what happened in one sentence. */
  const addText = async (text: string): Promise<LastAdd> => {
    const texts = splitItemTexts(String(text ?? ''));
    if (!texts.length) return report({ at: now(), ok: false, message: 'That is not item text.' });
    const prices = await loadPrices();
    const merge = readSettings(ctx).mergeStacks;
    let added = 0;
    let firstError: string | null = null;
    let lastRow: ScanItem | null = null;
    for (const t of texts) {
      const r = rowFromText(t, { id: newId(), now: now(), merge, prices });
      if ('error' in r) {
        firstError ??= r.error;
        continue;
      }
      const next = addRow(scan.items, r.row);
      scan = { ...scan, items: next.items };
      lastRow = next.row;
      added++;
    }
    if (added) changed();
    const failed = texts.length - added;
    if (!added) return report({ at: now(), ok: false, message: firstError ?? 'That is not an item.' });
    const what =
      texts.length === 1 && lastRow
        ? `Added ${lastRow.name ?? lastRow.baseType}${lastRow.unit === null ? ', no price' : ''}.`
        : `Added ${plural(added, 'item')}.`;
    return report({
      at: now(),
      ok: failed === 0,
      message: failed ? `${what} ${plural(failed, 'text')} could not be read.` : what,
    });
  };

  /** One press: one copy of the hovered item; a press while the copy runs is ignored, pricing is not. */
  const addHovered = async () => {
    if (capturing) return;
    capturing = true;
    let text: string | null = null;
    let failed = false;
    try {
      text = await s.captureItem();
    } catch (err) {
      ctx.log.error('inventory capture failed', err);
      failed = true;
    } finally {
      capturing = false;
    }
    if (readSettings(ctx).openOnAdd) ctx.overlay.open(PANEL);
    if (failed)
      return void report({
        at: now(),
        ok: false,
        message: 'The item could not be copied. See Logs for details.',
      });
    if (!text) return void report({ at: now(), ok: false, message: NO_ITEM });
    try {
      await addText(text);
    } catch (err) {
      ctx.log.error('inventory add failed', err);
      report({ at: now(), ok: false, message: 'The item could not be added. See Logs for details.' });
    }
  };

  ctx.handle('state', () => view());
  ctx.handle('add-text', (text: string) => addText(text));
  ctx.handle('add-clipboard', async () => {
    const text = await s.clipboard.readText();
    if (!splitItemTexts(text).length)
      return report({ at: now(), ok: false, message: 'The clipboard holds no item text.' });
    return addText(text);
  });
  ctx.handle('set-count', (id: string, count: number) => {
    const i = scan.items.findIndex((x) => x.id === String(id));
    if (i < 0) return false;
    scan = {
      ...scan,
      items: scan.items.map((x, j) => (j === i ? { ...x, count: clampCount(Number(count)) } : x)),
    };
    changed();
    return true;
  });
  ctx.handle('remove', (id: string) => {
    const items = scan.items.filter((x) => x.id !== String(id));
    if (items.length === scan.items.length) return false;
    scan = { ...scan, items };
    changed();
    return true;
  });
  ctx.handle('clear', () => {
    scan = { ...scan, items: [] };
    last = null;
    changed();
  });
  ctx.handle('refresh-prices', async () => {
    try {
      await s.economy.prices({ refresh: true });
    } catch (err) {
      priceError = errorText(err);
    }
    ctx.emit('scan');
  });
  ctx.handle('save-snapshot', async (): Promise<SnapshotSummary | null> => {
    await loadPrices();
    if (!scan.items.length) return null;
    const saved = snapshots.add({
      id: newId(),
      takenAt: now(),
      league: league(),
      rates: rates(),
      items: newestFirst(scan.items),
    });
    ctx.emit('snapshots');
    return saved;
  });
  ctx.handle('snapshots', (lg?: string | null) => snapshots.list(typeof lg === 'string' ? lg : null));
  ctx.handle('leagues', () => {
    const list = snapshots.leagues();
    const cur = league();
    return list.includes(cur) ? list : [cur, ...list];
  });
  ctx.handle('snapshot', (id: string): Snapshot | null => snapshots.get(String(id)));
  ctx.handle('delete-snapshot', (id: string) => {
    const ok = snapshots.remove(String(id));
    if (ok) ctx.emit('snapshots');
    return ok;
  });
  ctx.handle('toggle-panel', () => ctx.overlay.toggle(PANEL));

  let tabs: StashTab[] = [];
  let stashError: string | null = null;
  let addingTabs = false;
  const stashPath = (t: StashTab) =>
    `/stash/poe2/${encodeURIComponent(league())}/${encodeURIComponent(t.parent ?? t.id)}${t.parent ? `/${encodeURIComponent(t.id)}` : ''}`;

  const stashView = (): StashView => {
    const st = s.ggg.status();
    return {
      available: st.available,
      signedIn: st.signedIn,
      account: st.account,
      league: league(),
      tabs: st.signedIn ? tabs : [],
      error: stashError,
    };
  };
  ctx.handle('stash', () => stashView());
  ctx.handle('stash-sign-in', async () => {
    try {
      await s.ggg.signIn();
      stashError = null;
    } catch (err) {
      stashError = errorText(err);
    }
    ctx.emit('stash');
    return stashView();
  });
  ctx.handle('stash-sign-out', async () => {
    await s.ggg.signOut();
    tabs = [];
    ctx.emit('stash');
  });
  ctx.handle('stash-tabs', async () => {
    try {
      tabs = stashTabs(await s.ggg.get(`/stash/poe2/${encodeURIComponent(league())}`));
      stashError = tabs.length ? null : 'This league has no stash tabs on the account.';
    } catch (err) {
      stashError = errorText(err);
    }
    ctx.emit('stash');
    return stashView();
  });
  /** Adds the items of the chosen tabs, one API request per tab, in order. */
  ctx.handle('add-stash-tabs', async (ids: string[]): Promise<LastAdd> => {
    if (addingTabs) return report({ at: now(), ok: false, message: 'Tabs are being added already.' });
    const chosen = tabs.filter((t) => Array.isArray(ids) && ids.includes(t.id));
    if (!chosen.length) return report({ at: now(), ok: false, message: 'Pick at least one tab.' });
    addingTabs = true;
    try {
      const prices = await loadPrices();
      const merge = readSettings(ctx).mergeStacks;
      let added = 0;
      let failed = 0;
      for (const t of chosen) {
        try {
          for (const it of stashItems(await s.ggg.get(stashPath(t)))) {
            const row = rowFromStashItem(it, { id: newId(), now: now(), merge, prices });
            if (!row) continue;
            scan = { ...scan, items: addRow(scan.items, row).items };
            added++;
          }
        } catch (err) {
          ctx.log.warn(`stash tab ${t.name} could not be read`, err);
          failed++;
        }
      }
      if (added) changed();
      const what = `Added ${plural(added, 'item')} from ${plural(chosen.length - failed, 'tab')}.`;
      return report({
        at: now(),
        ok: failed === 0,
        message: failed ? `${what} ${plural(failed, 'tab')} could not be read.` : what,
      });
    } finally {
      addingTabs = false;
    }
  });
  ctx.bus.on('account:changed', () => {
    if (!s.ggg.status().signedIn) tabs = [];
    ctx.emit('stash');
  });

  /** The active build's gear priced with the current prices. */
  const gearView = async (): Promise<BuildGearView> => {
    const b = s.builds.active();
    if (!b) return { build: null, rows: [], total: 0, priced: 0, inScan: false };
    const rows = gearRows(b, await loadPrices());
    const who = b.ascendancy ? `${b.ascendancy} (${b.className})` : b.className || 'Unknown class';
    const prefix = buildRowPrefix(b);
    return {
      build: {
        title: `${b.character ? `${b.character}, ` : ''}${who}, level ${b.level}`,
        source: b.source === 'pob' ? 'Path of Building' : b.origin,
        league: b.league ?? null,
      },
      rows,
      total: rows.reduce((sum, r) => sum + (r.unit ?? 0) * r.count, 0),
      priced: rows.filter((r) => r.unit !== null).length,
      inScan: scan.items.some((x) => x.id.startsWith(prefix)),
    };
  };
  ctx.handle('build-gear', () => gearView());
  ctx.handle('add-build-gear', async (): Promise<LastAdd> => {
    const b = s.builds.active();
    if (!b) return report({ at: now(), ok: false, message: 'Import a build first.' });
    const prefix = buildRowPrefix(b);
    if (scan.items.some((x) => x.id.startsWith(prefix)))
      return report({ at: now(), ok: false, message: 'The gear of this build is in the scan already.' });
    const rows = gearRows(b, await loadPrices());
    if (!rows.length) return report({ at: now(), ok: false, message: 'This build has no gear to add.' });
    for (const item of scanItemsOf(b, rows, now())) scan = { ...scan, items: addRow(scan.items, item).items };
    changed();
    return report({ at: now(), ok: true, message: `Added ${plural(rows.length, 'row')} of build gear.` });
  });
  ctx.handle('open-build-import', () => s.showAppPage('tool:build-import/import'));
  ctx.bus.on('build:changed', () => ctx.emit('gear'));
  ctx.bus.on('economy:updated', () => ctx.emit('gear'));

  ctx.hotkeys.on('add', () => void addHovered());
  ctx.hotkeys.on('toggle', () => ctx.overlay.toggle(PANEL));
}

export default definePlugin({ manifest, migrations: MIGRATIONS, activate: (ctx) => wire(ctx) });
