import { Box } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import { Card, CardGrid, Page, usePlugin, usePluginData } from '@divbelt/ui';
import { useState } from 'react';
import { freshness } from '../shared/format';
import type { ListResult, TotalsView } from '../shared/types';
import { activeGroup, NoPrices } from './EconomyPanel';
import { PLUGIN, useNow, useOverview, useUnit, useView } from './hooks';
import {
  Converter,
  DetailView,
  PriceFilters,
  PriceList,
  RefreshAction,
  TotalsList,
  UnitSelect,
} from './parts';

/** The economy page: the price list beside the history chart and converter, with the totals below. */
export function EconomyPage(_props: PageProps) {
  const api = usePlugin(PLUGIN);
  const ov = useOverview();
  const o = ov.data;
  const now = useNow();
  const [unit, setUnit] = useUnit(o);
  const [view, setView] = useView(o);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const group = o && view ? activeGroup(o, view) : '';
  const query = { group, search, sort: view?.sort ?? 'value' };
  const count = usePluginData<ListResult>(PLUGIN, 'list', [{ ...query, limit: 1 }], ['prices']);
  const totals = usePluginData<TotalsView>(PLUGIN, 'totals', [], ['totals']);
  const ready = o && o.fetchedAt !== null && view;
  const fresh = o ? freshness(o, now) : null;
  const missing = o?.failed.length ? `, ${o.failed.length} categories did not load` : '';

  const refresh = () => {
    setBusy(true);
    void api.invoke('refresh').finally(() => {
      setBusy(false);
      ov.reload();
    });
  };

  return (
    <Page
      title="Economy"
      sub={o && fresh ? `${o.league}, ${fresh.text}${missing}` : 'Loading prices'}
      actions={
        <>
          <UnitSelect unit={unit} onChange={setUnit} />
          <RefreshAction loading={busy || Boolean(o?.loading)} onRefresh={refresh} />
        </>
      }
    >
      {!ready && <NoPrices overview={o} />}
      {ready && (
        <CardGrid cols="2:1">
          <Card
            title="Prices"
            count={count.data?.total}
            hint={search.trim() ? 'Search results from every category' : 'Pick an item to see its history'}
            testId="economy-prices-card"
          >
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, height: 600 }}>
              <PriceFilters
                overview={o}
                view={{ ...view, group }}
                search={search}
                onSearch={setSearch}
                onView={setView}
              />
              <PriceList
                overview={o}
                unit={unit}
                query={query}
                selected={selected}
                onSelect={(r) => setSelected(r.key)}
              />
            </Box>
          </Card>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
            <Card title="History" hint="Daily prices from poe.ninja" testId="economy-history-card">
              <DetailView
                rowKey={selected}
                overview={o}
                unit={unit}
                range={view.range}
                onRange={(range) => setView({ range })}
                chartHeight={160}
              />
            </Card>
            <Card
              title="Converter"
              hint="Converts at the current exchange prices"
              testId="economy-converter-card"
            >
              <Converter overview={o} />
            </Card>
          </Box>
        </CardGrid>
      )}
      {o && (
        <Card
          title="Totals"
          count={totals.data?.rows.length}
          hint="What the items you hold are worth at the current prices"
          testId="economy-totals-card"
        >
          <TotalsList overview={o} unit={unit} listHeight={240} />
        </Card>
      )}
    </Page>
  );
}
