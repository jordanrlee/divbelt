import { definePlugin, ToolError, z } from '@divbelt/plugin-api';
import { TradeClient, type SearchOptions, type SearchSpec } from '@divbelt/trade';
import { manifest } from '../shared/manifest';
import type { PriceResult, RatesInfo } from '../shared/types';
import { checkItem, emptyResult, search, type CheckDeps } from './check';

export default definePlugin({
  manifest,
  activate(ctx) {
    const trade = new TradeClient();
    const s = ctx.services;
    const deps: CheckDeps = {
      data: () => s.data(),
      prices: () => s.economy.prices(),
      trade,
      league: () => s.economy.league(),
      unit: () => s.economy.baseCurrency(),
    };
    let current: PriceResult | null = null;
    let counter = 0;
    const publish = (r: PriceResult) => {
      if (current && r.id < current.id) return;
      current = r;
      ctx.emit('result', r);
    };
    const options = (): SearchOptions => {
      const v = ctx.settings.get();
      const slack = Number(v.itemLevelSlack);
      return {
        minRatio: Number(v.minPercent) / 100,
        includeImplicits: Boolean(v.includeImplicits),
        onlineOnly: Boolean(v.onlineOnly),
        itemLevelSlack: slack > 0 ? slack : null,
      };
    };

    const run = async (advanced: boolean) => {
      const id = ++counter;
      const loading = emptyResult(id, deps.league(), deps.unit(), Date.now());
      const text = await s.captureItem({ advanced });
      if (!text) {
        publish({
          ...loading,
          state: 'error',
          error: 'No item under the cursor. Hover an item, then press the hotkey.',
        });
        ctx.overlay.open('result', { id });
        return;
      }
      publish(loading);
      ctx.overlay.open('result', { id });
      try {
        publish(await checkItem(text, id, deps, options(), Number(ctx.settings.get().listings)));
      } catch (err) {
        ctx.log.error('price check failed', err);
        publish({ ...loading, state: 'error', error: 'The price check failed. See Logs for details.' });
      }
    };

    ctx.hotkeys.on('check', () => void run(false));
    ctx.hotkeys.on('check-advanced', () => void run(true));
    ctx.handle('current', () => current);
    ctx.handle('check-text', async (text: string) => {
      const id = ++counter;
      publish(emptyResult(id, deps.league(), deps.unit(), Date.now()));
      ctx.overlay.open('result', { id });
      publish(await checkItem(text, id, deps, options(), Number(ctx.settings.get().listings)));
    });
    ctx.handle('research', async (spec: SearchSpec) => {
      if (!current) return;
      const base: PriceResult = { ...current, state: 'loading', trade: null, spec };
      publish(base);
      let prices = null;
      try {
        prices = await deps.prices();
      } catch {
        // listings show in their own currency
      }
      publish(await search(base, spec, deps, prices, Number(ctx.settings.get().listings)));
    });
    ctx.tool(
      {
        name: 'item',
        title: 'Price an item',
        description:
          "Prices item text the player gives you (the text Ctrl+C copies in the game): poe.ninja for currency and uniques, live trade listings with an estimate for other items. Prices are in the app's league.",
        input: z.object({ text: z.string().min(10).max(20_000) }),
        access: 'read',
      },
      async ({ text }) => {
        const r = await checkItem(text, 0, deps, options(), Number(ctx.settings.get().listings));
        if (r.state === 'error') throw new ToolError(r.error ?? 'The item could not be priced.');
        return {
          item: r.item,
          league: r.league,
          rates: { exaltedPerDivine: r.rates.exalted, chaosPerDivine: r.rates.chaos },
          ninja: r.ninja
            ? { divine: r.ninja.value, changePercent: r.ninja.change, listings: r.ninja.listings }
            : null,
          trade: r.trade
            ? {
                total: r.trade.total,
                url: r.trade.url,
                estimate: r.trade.estimate,
                listings: r.trade.listings.slice(0, 10),
              }
            : null,
        };
      },
    );
    ctx.handle('rates', async (): Promise<RatesInfo> => {
      const p = await deps.prices();
      return { league: p.snapshot.league, rates: p.snapshot.rates, fetchedAt: p.snapshot.fetchedAt };
    });
    ctx.handle('open-trade', (url: string) => {
      if (url.startsWith('https://www.pathofexile.com/trade2/')) void s.openExternal(url);
    });
  },
});
