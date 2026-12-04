import { ToolError, z, type MainContext } from '@divbelt/plugin-api';
import {
  DEFAULT_VIEW,
  type Detail,
  type ListQuery,
  type ListResult,
  type Overview,
  type PriceRow,
  type RangeKey,
} from '../shared/types';

export interface EconomyToolDeps {
  overview(): Promise<Overview>;
  list(q: ListQuery): Promise<ListResult>;
  detail(key: string, range: RangeKey): Promise<Detail | null>;
}

const DAY_MS = 86_400_000;
const round = (n: number) => Math.round(n * 10_000) / 10_000;

const row = (r: PriceRow) => ({
  key: r.key,
  name: r.name,
  baseType: r.baseType,
  group: r.group,
  divine: round(r.value),
  changePercent: r.change,
  volumeDivine: r.volume === null ? null : round(r.volume),
  listings: r.listings,
});

/** Registers the price tools; every price is poe.ninja's, in divine orbs. */
export function addEconomyTools(ctx: MainContext, d: EconomyToolDeps): void {
  ctx.tool(
    {
      name: 'prices',
      title: 'Find prices',
      description:
        'poe.ninja prices for the app\'s league, in divine orbs, with the change over 7 days in percent and the trade volume. A search looks in every group by name words. Without a search, the answer lists one group: Currency, or a "group" value from the answer\'s "groups" list.',
      input: z.object({
        search: z.string().max(100).default(''),
        group: z.string().max(60).default(DEFAULT_VIEW.group).describe('Used only without a search'),
        sort: z.enum(['value', 'change', 'volume', 'name']).default('value'),
        limit: z.number().int().min(1).max(50).default(20),
      }),
      access: 'read',
    },
    async ({ search, group, sort, limit }) => {
      const o = await d.overview();
      if (o.error && !o.fetchedAt) throw new ToolError(o.error);
      const r = await d.list({ group, search, sort, limit });
      return {
        league: o.league,
        fetchedAt: o.fetchedAt ? new Date(o.fetchedAt).toISOString() : null,
        stale: o.stale,
        rates: { exaltedPerDivine: o.rates.exalted, chaosPerDivine: o.rates.chaos },
        groups: o.groups.map((g) => ({ group: g.key, label: g.label, entries: g.count })),
        total: r.total,
        rows: r.rows.slice(0, limit).map(row),
      };
    },
  );

  ctx.tool(
    {
      name: 'history',
      title: 'Price history',
      description:
        'Daily prices of one entry in divine orbs, oldest first. Take the key from economy_prices.',
      input: z.object({
        key: z.string().min(1).max(200),
        range: z.enum(['7', '30', '90', 'all']).default('30').describe('Days, or all'),
      }),
      access: 'read',
    },
    async ({ key, range }) => {
      const r = await d.detail(key, range);
      if (!r) throw new ToolError(`There is no price for "${key}". Take a key from economy_prices.`);
      return {
        ...row(r.row),
        points: r.points.map((p) => ({
          date: new Date(p.day * DAY_MS).toISOString().slice(0, 10),
          divine: round(p.value),
        })),
      };
    },
  );
}
