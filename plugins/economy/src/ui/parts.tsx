import AddRounded from '@mui/icons-material/AddRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import SwapVertRounded from '@mui/icons-material/SwapVertRounded';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  InputBase,
  Typography,
} from '@mui/material';
import type { CurrencyUnit } from '@divbelt/economy';
import {
  Empty,
  IconAction,
  Price,
  SearchField,
  Select,
  Sparkline,
  TextInput,
  Trunc,
  usePlugin,
  usePluginData,
} from '@divbelt/ui';
import { useState } from 'react';
import { groupLabel, UNIQUES } from '../shared/groups';
import {
  activityText,
  amountText,
  changeText,
  convertAmount,
  freshness,
  parseAmount,
  price,
  UNIT_OPTIONS,
  UNITS,
} from '../shared/format';
import { dayOf, RANGES, rangeChange } from '../shared/history';
import type {
  CurrencyOption,
  Detail,
  ListResult,
  Overview,
  PriceRow,
  RangeKey,
  Rates,
  SortKey,
  TotalsView,
  ViewPrefs,
} from '../shared/types';
import { HistoryChart } from './HistoryChart';
import { PLUGIN, useIcon, useNow } from './hooks';

const SORTS: ReadonlyArray<{ value: SortKey; label: string }> = [
  { value: 'value', label: 'Highest price' },
  { value: 'change', label: 'Biggest rise' },
  { value: 'volume', label: 'Most traded' },
  { value: 'name', label: 'Name' },
];

const num = { fontVariantNumeric: 'tabular-nums' } as const;

/** Item art in a fixed square; an empty square while it loads. */
export function EntryIcon({ url, size = 28 }: { url: string | null; size?: number }) {
  const src = useIcon(url);
  return (
    <Box sx={{ width: size, height: size, flexShrink: 0, display: 'flex', alignItems: 'center' }}>
      {src && <img src={src} alt="" width={size} height={size} style={{ objectFit: 'contain' }} />}
    </Box>
  );
}

/** The age of the prices, dim when fresh and in warning color when old or offline. */
export function Freshness({ overview }: { overview: Overview }) {
  const now = useNow();
  const f = freshness(overview, now);
  const missing = overview.failed.length ? `, not loaded: ${overview.failed.map(groupLabel).join(', ')}` : '';
  return (
    <Box data-testid="economy-freshness" sx={{ minWidth: 0 }}>
      <Trunc variant="caption" color={f.warn || missing ? 'var(--ek-warn)' : undefined}>
        {`${overview.league}, ${f.text}${missing}`}
      </Trunc>
    </Box>
  );
}

export function UnitSelect({
  unit,
  onChange,
  width = 112,
}: {
  unit: CurrencyUnit | 'auto';
  onChange: (u: CurrencyUnit | 'auto') => void;
  width?: number;
}) {
  return (
    <Select
      value={unit}
      options={UNIT_OPTIONS}
      onChange={(v) => onChange(v as CurrencyUnit | 'auto')}
      width={width}
      testId="economy-unit"
    />
  );
}

export function RefreshAction({ loading, onRefresh }: { loading: boolean; onRefresh: () => void }) {
  return (
    <IconAction
      title={loading ? 'Updating prices' : 'Update prices now'}
      onClick={onRefresh}
      disabled={loading}
      testId="economy-refresh"
    >
      <RefreshRounded fontSize="small" />
    </IconAction>
  );
}

/** Search, group and sort controls over the price list. */
export function PriceFilters({
  overview,
  view,
  search,
  onSearch,
  onView,
  compactLayout,
}: {
  overview: Overview;
  view: ViewPrefs;
  search: string;
  onSearch: (s: string) => void;
  onView: (patch: Partial<ViewPrefs>) => void;
  compactLayout?: boolean;
}) {
  const groups = overview.groups.map((g) => ({ value: g.key, label: g.label }));
  return (
    <Box sx={{ display: 'flex', flexDirection: compactLayout ? 'column' : 'row', gap: 1 }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <SearchField
          value={search}
          onChange={onSearch}
          placeholder="Search all items"
          testId="economy-search"
        />
      </Box>
      <Box sx={{ display: 'flex', gap: 1, flexShrink: 0 }}>
        <Select
          value={view.group}
          options={groups}
          onChange={(g) => {
            onSearch('');
            onView({ group: g });
          }}
          width={compactLayout ? 236 : 180}
          testId="economy-group"
          disabled={!groups.length}
        />
        <Select
          value={view.sort}
          options={SORTS}
          onChange={(s) => onView({ sort: s as SortKey })}
          width={compactLayout ? 136 : 150}
          testId="economy-sort"
        />
      </Box>
    </Box>
  );
}

/** One price line: art, name, trend, change and price in fixed slots. */
function PriceLine({
  row,
  rates,
  unit,
  selected,
  showGroup,
  onSelect,
}: {
  row: PriceRow;
  rates: Rates;
  unit: CurrencyUnit | 'auto';
  selected: boolean;
  showGroup: boolean;
  onSelect: () => void;
}) {
  const p = price(row.value, rates, unit);
  const sub = showGroup
    ? row.group === UNIQUES
      ? `Unique ${row.baseType ?? ''}`.trim()
      : groupLabel(row.group)
    : (row.baseType ?? activityText(row, rates, unit));
  const change = changeText(row.change);
  return (
    <Box
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      data-testid={`economy-row-${row.key}`}
      onClick={onSelect}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect())}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.25,
        height: 44,
        px: 1,
        borderRadius: 'var(--ek-r-inner)',
        cursor: 'pointer',
        outline: 'none',
        bgcolor: selected ? 'var(--ek-obs3)' : 'transparent',
        '&:hover': { bgcolor: selected ? 'var(--ek-obs3)' : 'var(--ek-obs2)' },
        '&:focus-visible': { bgcolor: 'var(--ek-obs3)' },
      }}
    >
      <EntryIcon url={row.icon} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc variant="body2" sx={{ fontWeight: 700 }}>
          {row.name}
        </Trunc>
        <Trunc variant="caption">{sub || ' '}</Trunc>
      </Box>
      <Sparkline values={row.sparkline} width={56} height={22} />
      <Typography
        variant="caption"
        sx={{
          ...num,
          width: 48,
          textAlign: 'right',
          flexShrink: 0,
          fontWeight: 700,
          color:
            row.change === null ? 'text.secondary' : row.change >= 0 ? 'var(--ek-good)' : 'var(--ek-crit)',
        }}
      >
        {change}
      </Typography>
      <Box sx={{ width: 76, textAlign: 'right', flexShrink: 0 }}>
        <Price amount={p.amount} unit={p.unit} title={`${row.value.toPrecision(4)} divine`} />
      </Box>
    </Box>
  );
}

/** The scrolling price list for the current group or search. */
export function PriceList({
  overview,
  unit,
  query,
  selected,
  onSelect,
}: {
  overview: Overview;
  unit: CurrencyUnit | 'auto';
  query: { group: string; search: string; sort: SortKey };
  selected: string | null;
  onSelect: (row: PriceRow) => void;
}) {
  const list = usePluginData<ListResult>(PLUGIN, 'list', [query], ['prices']);
  const rows = list.data?.rows ?? [];
  const searching = query.search.trim().length > 0;
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, gap: 0.5 }}>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }} data-testid="economy-list">
        {list.data && rows.length === 0 && (
          <Empty>{searching ? 'Nothing matches this search.' : 'No prices in this category.'}</Empty>
        )}
        {rows.map((r) => (
          <PriceLine
            key={r.key}
            row={r}
            rates={overview.rates}
            unit={unit}
            selected={r.key === selected}
            showGroup={searching}
            onSelect={() => onSelect(r)}
          />
        ))}
      </Box>
      <Typography variant="caption" sx={{ height: 18, ...num }} data-testid="economy-count">
        {list.data
          ? list.data.total > rows.length
            ? `Showing ${rows.length} of ${list.data.total}`
            : `${list.data.total} ${list.data.total === 1 ? 'item' : 'items'}`
          : ' '}
      </Typography>
    </Box>
  );
}

/** The picked item: its chart, its price in every unit and a button to add it to the totals. */
export function DetailView({
  rowKey,
  overview,
  unit,
  range,
  onRange,
  chartHeight,
}: {
  rowKey: string | null;
  overview: Overview;
  unit: CurrencyUnit | 'auto';
  range: RangeKey;
  onRange: (r: RangeKey) => void;
  chartHeight: number;
}) {
  const api = usePlugin(PLUGIN);
  const detail = usePluginData<Detail | null>(PLUGIN, 'detail', [rowKey, range], ['prices']);
  const [addedKey, setAddedKey] = useState<string | null>(null);
  const added = addedKey !== null && addedKey === rowKey;
  const now = useNow();
  const d = rowKey && detail.data?.row.key === rowKey ? detail.data : null;
  const today = overview.fetchedAt ? dayOf(overview.fetchedAt) : dayOf(now);
  const change = d ? rangeChange(d.points) : null;

  if (!rowKey)
    return (
      <Box sx={{ height: chartHeight + 96 }} data-testid="economy-detail-none">
        <Empty fill>Pick an item to see its price history.</Empty>
      </Box>
    );

  return (
    <Box
      sx={{ height: chartHeight + 96, display: 'flex', flexDirection: 'column', gap: 1 }}
      data-testid="economy-detail"
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 36 }}>
        <EntryIcon url={d?.row.icon ?? null} size={32} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Trunc variant="body2" sx={{ fontWeight: 800 }}>
            {d?.row.name ?? ' '}
          </Trunc>
          <Trunc variant="caption">
            {d
              ? [
                  changeText(change) && `${changeText(change)} over this range`,
                  activityText(d.row, overview.rates, unit),
                ]
                  .filter(Boolean)
                  .join(', ') || ' '
              : ' '}
          </Trunc>
        </Box>
        <Select
          value={range}
          options={RANGES}
          onChange={(r) => onRange(r as RangeKey)}
          width={124}
          testId="economy-range"
        />
        <IconAction
          title={added ? 'Added to totals' : 'Add one to totals'}
          disabled={!d}
          onClick={() =>
            void api.invoke<boolean>('totals-add', rowKey, 1).then((ok) => ok && setAddedKey(rowKey))
          }
          testId="economy-add"
        >
          <AddRounded fontSize="small" />
        </IconAction>
      </Box>
      <HistoryChart
        points={d?.points ?? []}
        rates={overview.rates}
        unit={unit}
        height={chartHeight}
        today={today}
      />
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, height: 28 }} data-testid="economy-units">
        {UNITS.map((u) => {
          const ok = u.value === 'divine' || overview.rates[u.value] > 0;
          const p = d && ok ? price(d.row.value, overview.rates, u.value) : null;
          return (
            <Box key={u.value} sx={{ flex: 1, minWidth: 0 }}>
              <Price amount={p?.amount ?? '-'} unit={u.value} />
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}

/** Converts an amount of one currency into another at the current prices. */
export function Converter({ overview }: { overview: Overview }) {
  const list = usePluginData<CurrencyOption[]>(PLUGIN, 'currencies', [], ['prices']);
  const options = list.data ?? [];
  const [amount, setAmount] = useState('1');
  const [fromPick, setFrom] = useState('x:divine');
  const [toPick, setTo] = useState('x:exalted');
  const valueOf = (key: string) => options.find((o) => o.key === key);
  const from = valueOf(fromPick) ? fromPick : (options[0]?.key ?? '');
  const to = valueOf(toPick) ? toPick : (options[1]?.key ?? options[0]?.key ?? '');
  const n = parseAmount(amount);
  const a = valueOf(from);
  const b = valueOf(to);
  const result = n === null || !a || !b ? null : convertAmount(n, a.value, b.value);
  const divine = n !== null && a ? n * a.value : null;
  const opts = options.map((o) => ({ value: o.key, label: o.name }));

  if (list.data && !options.length) return <Empty>No currency prices to convert with.</Empty>;
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }} data-testid="economy-converter">
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
        <TextInput value={amount} onChange={setAmount} width={104} testId="economy-amount" maxLength={14} />
        <Box sx={{ flex: 1, minWidth: 0, '& .MuiInputBase-root': { width: '100%' } }}>
          <Select value={from} options={opts} onChange={setFrom} width={260} testId="economy-from" />
        </Box>
      </Box>
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
        <Box sx={{ width: 104, display: 'flex', justifyContent: 'center' }}>
          <IconAction
            title="Swap"
            onClick={() => {
              setFrom(to);
              setTo(from);
            }}
            testId="economy-swap"
          >
            <SwapVertRounded fontSize="small" />
          </IconAction>
        </Box>
        <Box sx={{ flex: 1, minWidth: 0, '& .MuiInputBase-root': { width: '100%' } }}>
          <Select value={to} options={opts} onChange={setTo} width={260} testId="economy-to" />
        </Box>
      </Box>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'baseline',
          gap: 1,
          minHeight: 56,
          px: 2,
          bgcolor: 'var(--ek-well)',
          borderRadius: 'var(--ek-r-inner)',
          py: 1.5,
        }}
      >
        <Typography
          variant="h2"
          component="span"
          sx={{ fontWeight: 800, ...num }}
          data-testid="economy-result"
        >
          {amountText(result)}
        </Typography>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Trunc variant="body2" color="text.secondary">
            {b?.name ?? ' '}
          </Trunc>
        </Box>
      </Box>
      <Box sx={{ display: 'flex', gap: 2, height: 24 }}>
        {UNITS.map((u) => {
          const ok = u.value === 'divine' || overview.rates[u.value] > 0;
          const p = divine !== null && ok ? price(divine, overview.rates, u.value) : null;
          return (
            <Box key={u.value} sx={{ flex: 1, minWidth: 0 }}>
              <Price amount={p?.amount ?? '-'} unit={u.value} />
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}

/** A quantity field that saves on Enter or when it loses focus. */
function QtyInput({ value, label, onSave }: { value: number; label: string; onSave: (n: number) => void }) {
  const [draft, setDraft] = useState(String(value));
  const commit = () => {
    const n = parseAmount(draft);
    if (n === null) setDraft(String(value));
    else if (Math.floor(n) !== value) onSave(n);
  };
  return (
    <InputBase
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
      inputProps={{ inputMode: 'numeric', 'aria-label': `Quantity of ${label}`, maxLength: 9 }}
      sx={{
        width: 72,
        height: 28,
        px: 1,
        fontSize: 13,
        flexShrink: 0,
        bgcolor: 'var(--ek-control)',
        borderRadius: '8px',
        '& input': { textAlign: 'right', p: 0, ...num },
      }}
    />
  );
}

/** The user's list of held items with quantities, each priced now, and the sum in every unit. */
export function TotalsList({
  overview,
  unit,
  listHeight,
}: {
  overview: Overview;
  unit: CurrencyUnit | 'auto';
  listHeight?: number;
}) {
  const api = usePlugin(PLUGIN);
  const totals = usePluginData<TotalsView>(PLUGIN, 'totals', [], ['totals', 'prices']);
  const [confirm, setConfirm] = useState(false);
  const t = totals.data;
  const rows = t?.rows ?? [];

  return (
    <Box
      sx={{ display: 'flex', flexDirection: 'column', gap: 1, flex: 1, minHeight: 0 }}
      data-testid="economy-totals"
    >
      <Box
        sx={{ flex: listHeight ? undefined : 1, height: listHeight, minHeight: 0, overflowY: 'auto' }}
        data-testid="economy-totals-list"
      >
        {t && rows.length === 0 && (
          <Empty>Nothing added yet. Pick an item in the price list and press the plus button.</Empty>
        )}
        {rows.map((r) => {
          const p = r.total === null ? null : price(r.total, overview.rates, unit);
          return (
            <Box
              key={r.key}
              data-testid={`economy-total-${r.key}`}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1.25,
                height: 40,
                px: 1,
                borderRadius: 'var(--ek-r-inner)',
                '&:nth-of-type(odd)': { bgcolor: 'var(--ek-well)' },
              }}
            >
              <EntryIcon url={r.icon} size={24} />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Trunc
                  variant="body2"
                  sx={{ fontWeight: 700 }}
                  color={r.each === null ? 'text.secondary' : undefined}
                >
                  {r.each === null ? `${r.name}, no price now` : r.name}
                </Trunc>
              </Box>
              <QtyInput
                key={r.qty}
                value={r.qty}
                label={r.name}
                onSave={(n) => void api.invoke('totals-set', r.key, n)}
              />
              <Box sx={{ width: 76, textAlign: 'right', flexShrink: 0 }}>
                {p ? <Price amount={p.amount} unit={p.unit} /> : <Typography variant="body2">-</Typography>}
              </Box>
              <IconAction title={`Remove ${r.name}`} onClick={() => void api.invoke('totals-remove', r.key)}>
                <CloseRounded fontSize="small" />
              </IconAction>
            </Box>
          );
        })}
      </Box>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 2,
          minHeight: 52,
          px: 2,
          bgcolor: 'var(--ek-well)',
          borderRadius: 'var(--ek-r-inner)',
        }}
        data-testid="economy-sum"
      >
        <Typography variant="caption" sx={{ fontWeight: 700, width: 40, flexShrink: 0 }}>
          Total
        </Typography>
        {UNITS.map((u) => {
          const ok = u.value === 'divine' || overview.rates[u.value] > 0;
          const p = t && ok ? price(t.total, overview.rates, u.value) : null;
          return (
            <Box key={u.value} sx={{ flex: 1, minWidth: 0 }} data-testid={`economy-sum-${u.value}`}>
              <Price amount={p?.amount ?? '-'} unit={u.value} />
            </Box>
          );
        })}
        <Box sx={{ visibility: rows.length ? 'visible' : 'hidden' }}>
          <Button
            size="small"
            variant="outlined"
            onClick={() => setConfirm(true)}
            data-testid="economy-clear"
          >
            Clear
          </Button>
        </Box>
      </Box>
      <Typography variant="caption" sx={{ height: 18 }}>
        {t && t.unpriced > 0
          ? `${t.unpriced} ${t.unpriced === 1 ? 'item has' : 'items have'} no price now and count as 0`
          : ' '}
      </Typography>
      <Dialog open={confirm} onClose={() => setConfirm(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Clear the totals?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">This removes every item from the list.</Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button variant="outlined" onClick={() => setConfirm(false)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            data-testid="economy-clear-confirm"
            onClick={() => {
              setConfirm(false);
              void api.invoke('totals-clear');
            }}
          >
            Clear
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
