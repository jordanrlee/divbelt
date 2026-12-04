import { Box } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import { Card, CardGrid, Empty, Page, usePlugin, usePluginData } from '@divbelt/ui';
import { useState } from 'react';
import { ALL, holdOrder } from '../shared/rank';
import type { ListQuery, ListResult, Overview, WatchView } from '../shared/types';
import { PLUGIN, useNow, useOverview } from './hooks';
import {
  CheckAction,
  DetailView,
  FilterBar,
  freshnessText,
  OpportunityList,
  RefreshAction,
  WatchList,
  type Filters,
} from './parts';

/** The query the list asks for, from the filter controls and the saved minimum volume. */
export function toQuery(f: Filters, o: Overview): ListQuery {
  return {
    category: o.categories.some((c) => c.key === f.category) ? f.category : ALL,
    search: f.search,
    minVolume: f.minVolume === '' ? o.settings.minVolume : Number(f.minVolume),
    minSpread: f.minSpread === 'any' ? null : Number(f.minSpread),
    minLiquidity: f.minLiquidity,
    sort: f.sort,
  };
}

/** A plain line in place of the list while rates load or when they failed. */
export function NoData({ overview }: { overview: Overview | null }) {
  return (
    <Box data-testid="flip-no-data">
      <Empty>
        {overview?.fetchedAt === null && overview.error && !overview.loading
          ? overview.error
          : 'Loading rates'}
      </Empty>
    </Box>
  );
}

/** The flipping page: opportunities beside the picked item, with the watchlist below. */
export function FlipPage(_props: PageProps) {
  const api = usePlugin(PLUGIN);
  const ov = useOverview();
  const o = ov.data;
  const now = useNow();
  const [filters, setFilters] = useState<Filters>({
    category: ALL,
    search: '',
    minVolume: '',
    minSpread: 'any',
    minLiquidity: 'low',
    sort: 'score',
  });
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const query = o ? toQuery(filters, o) : null;
  const list = usePluginData<ListResult>(PLUGIN, 'list', [query], ['prices']);
  const watch = usePluginData<WatchView>(PLUGIN, 'watchlist', [], ['prices', 'watch']);
  const ready = o && o.fetchedAt !== null && query;
  const sig = JSON.stringify(query);
  // the order holds while an item is open, so opening one never moves the rows
  const [held, setHeld] = useState<{ sig: string; order: string[] } | null>(null);
  const shown = list.data && query ? holdOrder(list.data, held?.sig === sig ? held.order : null) : null;

  const refresh = () => {
    setHeld(null);
    setBusy(true);
    void api.invoke('refresh').finally(() => {
      setBusy(false);
      ov.reload();
    });
  };
  const check = () => {
    const keys = (shown?.rows ?? []).filter((r) => !r.checked && r.detailsId).map((r) => r.key);
    setHeld(null);
    void api.invoke('check', keys);
  };
  const filterFor = o
    ? { ...filters, minVolume: filters.minVolume === '' ? String(o.settings.minVolume) : filters.minVolume }
    : filters;

  return (
    <Page
      title="Currency flipping"
      sub={
        o
          ? `${freshnessText(o, now)}. Rates are poe.ninja snapshots and lag the live exchange.`
          : 'Loading rates'
      }
      actions={
        o && (
          <>
            <CheckAction overview={o} list={shown} onCheck={check} />
            <RefreshAction loading={busy || o.loading} onRefresh={refresh} />
          </>
        )
      }
    >
      {!ready && <NoData overview={o} />}
      {ready && (
        <CardGrid cols="2:1">
          <Card
            title="Opportunities"
            count={shown?.total}
            hint="Spreads between the markets of each item, after costs"
            testId="flip-opportunities-card"
          >
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, height: 640 }}>
              <FilterBar
                overview={o}
                filters={filterFor}
                onChange={(patch) => setFilters((f) => ({ ...f, ...patch }))}
              />
              <OpportunityList
                overview={o}
                list={shown}
                searching={filters.search.trim().length > 0}
                selected={selected}
                onSelect={(r) => {
                  setSelected(r.key);
                  if (held?.sig !== sig && shown) setHeld({ sig, order: shown.rows.map((x) => x.key) });
                }}
              />
            </Box>
          </Card>
          <Card title="Item" hint="Markets, daily history and a round trip" testId="flip-detail-card">
            <DetailView rowKey={selected} overview={o} />
          </Card>
        </CardGrid>
      )}
      {o && (
        <Card
          title="Watchlist"
          count={watch.data?.rows.length}
          hint="The overlay panel shows the same list over the game"
          testId="flip-watch-card"
        >
          <WatchList view={watch.data} costPct={o.settings.costPct} listHeight={240} onPick={setSelected} />
        </Card>
      )}
    </Page>
  );
}
