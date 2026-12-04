import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Tab, Tabs, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { Empty, IconAction, usePlugin } from '@divbelt/ui';
import { useState, type ReactNode } from 'react';
import type { Overview, ViewPrefs } from '../shared/types';
import { PLUGIN, useOverview, useUnit, useView } from './hooks';
import {
  Converter,
  DetailView,
  Freshness,
  PriceFilters,
  PriceList,
  RefreshAction,
  TotalsList,
  UnitSelect,
} from './parts';

type TabId = 'prices' | 'totals' | 'convert';

const TABS: ReadonlyArray<{ id: TabId; label: string }> = [
  { id: 'prices', label: 'Prices' },
  { id: 'totals', label: 'Totals' },
  { id: 'convert', label: 'Convert' },
];

/** The group to show: the saved one while it exists, else the first group. */
export const activeGroup = (o: Overview, view: ViewPrefs): string =>
  o.groups.some((g) => g.key === view.group) ? view.group : (o.groups[0]?.key ?? view.group);

/** A plain line in place of the prices while they load or when they failed. */
export function NoPrices({ overview }: { overview: Overview | null }) {
  return (
    <Box data-testid="economy-no-prices">
      <Empty>
        {overview?.fetchedAt === null && overview.error && !overview.loading
          ? overview.error
          : 'Loading prices'}
      </Empty>
    </Box>
  );
}

/** The economy overlay: prices with history, totals and a converter, in tabs. */
export function EconomyPanel({ close }: PanelProps) {
  const api = usePlugin(PLUGIN);
  const ov = useOverview();
  const o = ov.data;
  const [unit, setUnit] = useUnit(o);
  const [view, setView] = useView(o);
  const [tab, setTab] = useState<TabId>('prices');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ready = o && o.fetchedAt !== null && view;

  const refresh = () => {
    setBusy(true);
    void api.invoke('refresh').finally(() => {
      setBusy(false);
      ov.reload();
    });
  };

  let body: ReactNode = <NoPrices overview={o} />;
  if (tab === 'totals' && o) body = <TotalsList overview={o} unit={unit} />;
  else if (ready && tab === 'convert') body = <Converter overview={o} />;
  else if (ready && tab === 'prices') {
    const group = activeGroup(o, view);
    body = (
      <>
        <PriceFilters
          overview={o}
          view={{ ...view, group }}
          search={search}
          onSearch={setSearch}
          onView={setView}
          compactLayout
        />
        <PriceList
          overview={o}
          unit={unit}
          query={{ group, search, sort: view.sort }}
          selected={selected}
          onSelect={(r) => setSelected(r.key)}
        />
        <DetailView
          rowKey={selected}
          overview={o}
          unit={unit}
          range={view.range}
          onRange={(range) => setView({ range })}
          chartHeight={112}
        />
      </>
    );
  }

  return (
    <Box
      data-testid="economy-panel"
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', p: 2, gap: 1.25 }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minHeight: 44 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h3" noWrap>
            Economy
          </Typography>
          {o ? <Freshness overview={o} /> : <Typography variant="caption"> </Typography>}
        </Box>
        <UnitSelect unit={unit} onChange={setUnit} width={104} />
        <RefreshAction loading={busy || Boolean(o?.loading)} onRefresh={refresh} />
        <IconAction title="Close" onClick={close} testId="economy-close">
          <CloseRounded fontSize="small" />
        </IconAction>
      </Box>
      <Tabs
        value={tab}
        onChange={(_e, v: TabId) => setTab(v)}
        aria-label="Economy view"
        sx={{ minHeight: 40 }}
      >
        {TABS.map((t) => (
          <Tab key={t.id} value={t.id} label={t.label} data-testid={`economy-tab-${t.id}`} />
        ))}
      </Tabs>
      <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 1.25 }}>{body}</Box>
    </Box>
  );
}
