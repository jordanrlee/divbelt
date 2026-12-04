import CloseRounded from '@mui/icons-material/CloseRounded';
import ManageSearchRounded from '@mui/icons-material/ManageSearchRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import StarBorderRounded from '@mui/icons-material/StarBorderRounded';
import StarRounded from '@mui/icons-material/StarRounded';
import { Box, Tooltip, Typography } from '@mui/material';
import {
  Chip,
  Empty,
  IconAction,
  SearchField,
  Select,
  Sparkline,
  TextInput,
  Trunc,
  usePlugin,
  usePluginData,
  type Tone,
} from '@divbelt/ui';
import { useState, type ReactNode } from 'react';
import { roundTrip } from '../shared/flip';
import {
  ageText,
  amountText,
  currencyName,
  currencyShort,
  LIQUIDITY_LABEL,
  parseAmount,
  pctText,
  ratioText,
} from '../shared/format';
import { ALL, categoryLabel } from '../shared/rank';
import type {
  Detail,
  Flip,
  Liquidity,
  ListResult,
  Opportunity,
  Overview,
  MinLiquidity,
  SortKey,
  WatchRow,
  WatchView,
} from '../shared/types';
import { PLUGIN, useIcon, useNow } from './hooks';
import { PairChart } from './PairChart';

const num = { fontVariantNumeric: 'tabular-nums' } as const;
export const SNAPSHOT_NOTE = 'Rates are poe.ninja snapshots and lag the live exchange';

export const SORTS: ReadonlyArray<{ value: SortKey; label: string }> = [
  { value: 'score', label: 'Best flips' },
  { value: 'spread', label: 'Biggest spread' },
  { value: 'volume', label: 'Most traded' },
  { value: 'trend', label: 'Biggest rise' },
  { value: 'name', label: 'Name' },
];

export const SPREADS = [
  { value: 'any', label: 'Any spread' },
  { value: '0', label: 'Spread > 0%' },
  { value: '2', label: 'Spread > 2%' },
  { value: '5', label: 'Spread > 5%' },
  { value: '10', label: 'Spread > 10%' },
  { value: '25', label: 'Spread > 25%' },
] as const;

export const LIQUIDITIES: ReadonlyArray<{ value: MinLiquidity; label: string }> = [
  { value: 'any', label: 'Any liquidity' },
  { value: 'low', label: 'Low and up' },
  { value: 'medium', label: 'Medium and up' },
];

/** Why a marked spread is likely not real. */
export const SUSPECT_TIP =
  'The two markets were sampled at different times, so this spread is likely not real. Check both rates in the game before you trade.';

const VOLUMES = [0, 1, 5, 25, 100];

/** Volume choices, with the saved setting among them. */
export function volumeOptions(saved: number) {
  const values = [...new Set([...VOLUMES, saved])].sort((a, b) => a - b);
  return values.map((v) => ({ value: String(v), label: v ? `${amountText(v)}+ div a day` : 'Any volume' }));
}

const LIQ_TONE: Record<Liquidity, Tone> = { high: 'good', medium: 'dim', low: 'warn', thin: 'crit' };
const LIQ_HINT =
  'How much trades in a day, on a log scale: high from about 250 divine orbs, thin below about 3. Uses the thinner of the two markets of a flip.';

/** A dim column label that explains itself on hover. */
function Head({
  children,
  tip,
  width,
  align = 'right',
}: {
  children: string;
  tip: string;
  width?: number;
  align?: 'left' | 'right';
}) {
  return (
    <Tooltip title={tip} placement="top">
      <Typography
        variant="caption"
        noWrap
        sx={{
          width,
          flex: width ? undefined : 1,
          minWidth: 0,
          flexShrink: 0,
          textAlign: align,
          fontWeight: 700,
          color: 'text.secondary',
          cursor: 'help',
        }}
      >
        {children}
      </Typography>
    </Tooltip>
  );
}

/** Item art in a fixed square; an empty square while it loads. */
export function EntryIcon({ url, size = 28 }: { url: string | null; size?: number }) {
  const src = useIcon(url);
  return (
    <Box sx={{ width: size, height: size, flexShrink: 0, display: 'flex', alignItems: 'center' }}>
      {src && <img src={src} alt="" width={size} height={size} style={{ objectFit: 'contain' }} />}
    </Box>
  );
}

/** League, age of the rates and the snapshot note, in warning color when the last update failed. */
export function freshnessText(o: Overview, now: number): string {
  const age = o.fetchedAt === null ? 'no rates yet' : ageText(o.fetchedAt, now);
  const failed = o.failed.length ? `, not loaded: ${o.failed.map(categoryLabel).join(', ')}` : '';
  return `${o.league}, ${age}${failed}`;
}

export function Freshness({ overview, note = true }: { overview: Overview; note?: boolean }) {
  const now = useNow();
  return (
    <Box data-testid="flip-freshness" sx={{ minWidth: 0 }}>
      <Trunc variant="caption" color={overview.error ? 'var(--ek-warn)' : undefined}>
        {note ? `${freshnessText(overview, now)}. ${SNAPSHOT_NOTE}.` : freshnessText(overview, now)}
      </Trunc>
    </Box>
  );
}

export function RefreshAction({ loading, onRefresh }: { loading: boolean; onRefresh: () => void }) {
  return (
    <IconAction
      title={loading ? 'Updating rates' : 'Update rates now'}
      onClick={onRefresh}
      disabled={loading}
      testId="flip-refresh"
    >
      <RefreshRounded fontSize="small" />
    </IconAction>
  );
}

export function CheckAction({
  overview,
  list,
  onCheck,
}: {
  overview: Overview;
  list: ListResult | null;
  onCheck: () => void;
}) {
  const busy = overview.checking !== null;
  const none = !list || list.unchecked === 0;
  return (
    <IconAction
      title={
        busy
          ? 'Loading markets'
          : none
            ? 'Every listed item has its markets loaded'
            : 'Load the markets of the first 20 unchecked items in the list'
      }
      onClick={onCheck}
      disabled={busy || none}
      testId="flip-check"
    >
      <ManageSearchRounded fontSize="small" />
    </IconAction>
  );
}

export interface Filters {
  category: string;
  search: string;
  minVolume: string;
  minSpread: string;
  minLiquidity: MinLiquidity;
  sort: SortKey;
}

/** Search, category, volume, spread, liquidity and sort controls over the list. */
export function FilterBar({
  overview,
  filters,
  onChange,
}: {
  overview: Overview;
  filters: Filters;
  onChange: (patch: Partial<Filters>) => void;
}) {
  const cats = [
    { value: ALL, label: 'Every category' },
    ...overview.categories.map((c) => ({ value: c.key, label: c.label })),
  ];
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      <Box sx={{ display: 'flex', gap: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <SearchField
            value={filters.search}
            onChange={(search) => onChange({ search })}
            placeholder="Search every category"
            testId="flip-search"
          />
        </Box>
        <Select
          value={filters.category}
          options={cats}
          onChange={(category) => onChange({ category, search: '' })}
          width={180}
          testId="flip-category"
        />
      </Box>
      <Box sx={{ display: 'flex', gap: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Select
            value={filters.minVolume}
            options={volumeOptions(overview.settings.minVolume)}
            onChange={(minVolume) => onChange({ minVolume })}
            width="100%"
            testId="flip-volume"
          />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Select
            value={filters.minSpread}
            options={SPREADS}
            onChange={(minSpread) => onChange({ minSpread })}
            width="100%"
            testId="flip-spread"
          />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Select
            value={filters.minLiquidity}
            options={LIQUIDITIES}
            onChange={(v) => onChange({ minLiquidity: v as MinLiquidity })}
            width="100%"
            testId="flip-liquidity"
          />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Select
            value={filters.sort}
            options={SORTS}
            onChange={(s) => onChange({ sort: s as SortKey })}
            width="100%"
            testId="flip-sort"
          />
        </Box>
      </Box>
    </Box>
  );
}

const COL = { trend: 104, volume: 64, liq: 72, spread: 64 } as const;

/** What the spread of a row means, for its tooltip. */
export function spreadTip(flip: Flip | null, checked: boolean, costPct: number): string {
  if (!checked) return 'Markets not loaded yet. Pick the item, or use the check button above the list.';
  if (!flip) return 'This item trades in one market only, so there is nothing to flip.';
  return (
    `Buy with ${currencyName(flip.buy.currency).toLowerCase()} at ${amountText(flip.buy.rate)} ${currencyShort(flip.buy.currency)} each, ` +
    `sell for ${currencyName(flip.sell.currency).toLowerCase()} at ${amountText(flip.sell.rate)} ${currencyShort(flip.sell.currency)}. ` +
    `${ratioText(flip.gross)} before costs, ${ratioText(flip.net)} after three trades at ${costPct}% each.`
  );
}

const spreadColor = (flip: Flip | null) =>
  !flip ? 'text.secondary' : flip.net > 0 ? 'var(--ek-good)' : 'var(--ek-crit)';

/** The net spread in a fixed slot; a spread too wide to be real shows a "Check" chip instead. */
export function SpreadCell({
  flip,
  checked,
  costPct,
  width,
  testId,
  empty,
}: {
  flip: Flip | null;
  checked: boolean;
  costPct: number;
  width: number;
  testId: string;
  empty?: string;
}) {
  if (flip?.suspect)
    return (
      <Box data-testid={testId} sx={{ width, flexShrink: 0, display: 'flex', justifyContent: 'flex-end' }}>
        <Chip tone="warn" title={`${SUSPECT_TIP} ${spreadTip(flip, true, costPct)}`}>
          Check
        </Chip>
      </Box>
    );
  return (
    <Tooltip title={spreadTip(flip, checked, costPct)} placement="top-end">
      <Typography
        variant="body2"
        data-testid={testId}
        sx={{ ...num, width, flexShrink: 0, textAlign: 'right', fontWeight: 800, color: spreadColor(flip) }}
      >
        {flip ? ratioText(flip.net) : (empty ?? (checked ? '-' : '?'))}
      </Typography>
    </Tooltip>
  );
}

export function LiquidityChip({ liquidity }: { liquidity: Liquidity }) {
  return (
    <Chip tone={LIQ_TONE[liquidity]} title={LIQ_HINT}>
      {LIQUIDITY_LABEL[liquidity]}
    </Chip>
  );
}

function OpportunityLine({
  row,
  costPct,
  selected,
  showCategory,
  onSelect,
}: {
  row: Opportunity;
  costPct: number;
  selected: boolean;
  showCategory: boolean;
  onSelect: () => void;
}) {
  const sub = row.flip
    ? `Buy with ${currencyShort(row.flip.buy.currency)}, sell for ${currencyShort(row.flip.sell.currency)}`
    : showCategory || !row.checked
      ? categoryLabel(row.category)
      : 'One market only';
  return (
    <Box
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      data-testid={`flip-row-${row.key}`}
      onClick={onSelect}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect())}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        height: 48,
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
        <Trunc variant="caption">{sub}</Trunc>
      </Box>
      <Tooltip title={row.watched ? 'On your watchlist' : ''}>
        <StarRounded
          data-testid={`flip-watched-${row.key}`}
          sx={{
            fontSize: 16,
            flexShrink: 0,
            color: 'var(--ek-bone)',
            visibility: row.watched ? 'visible' : 'hidden',
          }}
        />
      </Tooltip>
      <Box sx={{ width: COL.trend, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 0.5 }}>
        <Sparkline values={row.sparkline} width={48} height={22} />
        <Typography
          variant="caption"
          sx={{
            ...num,
            flex: 1,
            textAlign: 'right',
            fontWeight: 700,
            color:
              row.change === null ? 'text.secondary' : row.change >= 0 ? 'var(--ek-good)' : 'var(--ek-crit)',
          }}
        >
          {pctText(row.change)}
        </Typography>
      </Box>
      <Typography variant="body2" sx={{ ...num, width: COL.volume, flexShrink: 0, textAlign: 'right' }}>
        {amountText(row.volume)}
      </Typography>
      <Box sx={{ width: COL.liq, flexShrink: 0, display: 'flex', justifyContent: 'flex-end' }}>
        <LiquidityChip liquidity={row.liquidity} />
      </Box>
      <SpreadCell
        flip={row.flip}
        checked={row.checked}
        costPct={costPct}
        width={COL.spread}
        testId={`flip-spread-${row.key}`}
      />
    </Box>
  );
}

/** The column heads and the scrolling opportunity list. */
export function OpportunityList({
  overview,
  list,
  searching,
  selected,
  onSelect,
}: {
  overview: Overview;
  list: ListResult | null;
  searching: boolean;
  selected: string | null;
  onSelect: (row: Opportunity) => void;
}) {
  const rows = list?.rows ?? [];
  const cost = overview.settings.costPct;
  const c = overview.checking;
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, gap: 0.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 24, px: 1 }}>
        <Box sx={{ width: 28, flexShrink: 0 }} />
        <Head tip="The item and the markets of its best flip" align="left">
          Item
        </Head>
        <Box sx={{ width: 16, flexShrink: 0 }} />
        <Head tip="Change of the price over the last seven days" width={COL.trend}>
          Trend 7d
        </Head>
        <Head tip="Value traded in the busiest market over the last day, in divine orbs" width={COL.volume}>
          Volume
        </Head>
        <Head tip={LIQ_HINT} width={COL.liq}>
          Liquidity
        </Head>
        <Head
          tip={`Buy in the cheapest market, sell in the dearest, change back: the result after three trades at ${cost}% each. A question mark means not loaded yet. Check marks a spread too wide to be real.`}
          width={COL.spread}
        >
          Spread
        </Head>
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }} data-testid="flip-list">
        {list && rows.length === 0 && (
          <Empty>{searching ? 'Nothing matches this search.' : 'No items match these filters.'}</Empty>
        )}
        {rows.map((r) => (
          <OpportunityLine
            key={r.key}
            row={r}
            costPct={cost}
            selected={r.key === selected}
            showCategory={searching}
            onSelect={() => onSelect(r)}
          />
        ))}
      </Box>
      <Typography variant="caption" sx={{ height: 18, ...num }} data-testid="flip-count">
        {c
          ? `Loading markets, ${c.done} of ${c.total}`
          : list
            ? [
                list.total > rows.length
                  ? `Showing ${rows.length} of ${list.total}`
                  : `${list.total} ${list.total === 1 ? 'item' : 'items'}`,
                list.unchecked ? `${list.unchecked} not checked yet` : '',
              ]
                .filter(Boolean)
                .join(', ')
            : ' '}
      </Typography>
    </Box>
  );
}

const RANGES = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
];

/** A label and a value on one fixed-height line. */
function Line({ label, children, testId }: { label: string; children: ReactNode; testId?: string }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 24 }} data-testid={testId}>
      <Typography variant="caption" noWrap sx={{ flex: 1, minWidth: 0, color: 'text.secondary' }}>
        {label}
      </Typography>
      <Typography variant="body2" noWrap sx={{ ...num, fontWeight: 700 }}>
        {children}
      </Typography>
    </Box>
  );
}

/** Follows a typed stake through the best flip of the picked item. */
export function RoundTripBox({ detail, overview }: { detail: Detail | null; overview: Overview }) {
  const [amount, setAmount] = useState('100');
  const flip = detail?.row.flip ?? null;
  const cost = overview.settings.costPct;
  const n = parseAmount(amount);
  const r = flip && n !== null ? roundTrip(n, flip, overview.rates, cost) : null;
  const buy = flip ? currencyShort(flip.buy.currency) : '';
  const sell = flip ? currencyShort(flip.sell.currency) : '';
  const name = detail?.row.name ?? 'items';
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }} data-testid="flip-roundtrip">
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 40 }}>
        <TextInput value={amount} onChange={setAmount} width={112} testId="flip-amount" maxLength={12} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Trunc variant="body2" color="text.secondary">
            {flip ? `${currencyName(flip.buy.currency).toLowerCase()} to spend` : 'No flip for this item'}
          </Trunc>
        </Box>
      </Box>
      <Line label={`${name} you buy`}>{r ? amountText(r.items) : '-'}</Line>
      <Line label={`Sold for ${sell || 'the sell currency'}`}>
        {r ? `${amountText(r.proceeds)} ${sell}` : '-'}
      </Line>
      <Line label={`Changed back to ${buy || 'the buy currency'}`}>
        {r ? `${amountText(r.back)} ${buy}` : '-'}
      </Line>
      <Line label="Result" testId="flip-profit">
        <Box
          component="span"
          sx={{
            color: !r
              ? undefined
              : flip?.suspect
                ? 'var(--ek-warn)'
                : r.profit > 0
                  ? 'var(--ek-good)'
                  : 'var(--ek-crit)',
          }}
        >
          {r ? `${r.profit > 0 ? '+' : ''}${amountText(r.profit)} ${buy} (${ratioText(r.ratio)})` : '-'}
        </Box>
      </Line>
    </Box>
  );
}

const SHORT_NAME: Record<string, string> = { divine: 'Divine', exalted: 'Exalted', chaos: 'Chaos' };

/** The picked item: its markets, the history of one market, the round trip and the watch button. */
export function DetailView({ rowKey, overview }: { rowKey: string | null; overview: Overview }) {
  const api = usePlugin(PLUGIN);
  const detail = usePluginData<Detail | null>(PLUGIN, 'detail', [rowKey], ['prices']);
  const now = useNow();
  const [pairPick, setPair] = useState<string | null>(null);
  const [range, setRange] = useState('30');
  const d = rowKey && detail.data?.row.key === rowKey ? detail.data : null;
  const flip = d?.row.flip ?? null;
  const charts = d ? [...d.pairs.map((p) => p.currency), ...d.inactive] : [];
  const pair =
    pairPick && charts.includes(pairPick) ? pairPick : (flip?.sell.currency ?? charts[0] ?? 'divine');
  const history = d ? (d.pairs.find((p) => p.currency === pair)?.history ?? []) : [];
  const last = history[history.length - 1]?.day ?? 0;
  const days = history.filter((h) => h.day > last - Number(range));
  const loading = rowKey !== null && !d && detail.data === null && !detail.error;

  if (!rowKey)
    return (
      <Box sx={{ height: 620 }} data-testid="flip-detail-none">
        <Empty fill>Pick an item to see its markets and history.</Empty>
      </Box>
    );

  return (
    <Box sx={{ height: 620, display: 'flex', flexDirection: 'column', gap: 1.5 }} data-testid="flip-detail">
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 36 }}>
        <EntryIcon url={d?.row.icon ?? null} size={32} />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Trunc variant="body2" sx={{ fontWeight: 800 }}>
            {d?.row.name ?? (loading ? 'Loading markets' : 'No market data for this item')}
          </Trunc>
          <Trunc variant="caption" color={flip?.suspect ? 'var(--ek-warn)' : undefined}>
            {d
              ? flip?.suspect
                ? SUSPECT_TIP
                : `${categoryLabel(d.row.category)}, ${ageText(d.fetchedAt, now).replace('updated ', 'loaded ')}`
              : ' '}
          </Trunc>
        </Box>
        <IconAction
          title={d?.row.watched ? 'Remove from watchlist' : 'Add to watchlist'}
          disabled={!d}
          onClick={() => void api.invoke(d?.row.watched ? 'watch-remove' : 'watch-add', rowKey)}
          testId="flip-watch"
        >
          {d?.row.watched ? <StarRounded fontSize="small" /> : <StarBorderRounded fontSize="small" />}
        </IconAction>
      </Box>

      <Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, height: 22, px: 1 }}>
          <Head tip="The currency the item trades against" align="left">
            Market
          </Head>
          <Head tip="Units of that currency for one item, now" width={68}>
            Rate
          </Head>
          <Head tip="The rate turned into divine orbs through the core exchange rates" width={56}>
            In divine
          </Head>
          <Head tip="Value traded in this market over the last day, in divine orbs" width={48}>
            Volume
          </Head>
        </Box>
        <Box
          sx={{ height: 128, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 0.5 }}
          data-testid="flip-pairs"
        >
          {d && d.pairs.length === 0 && <Empty>No market has a current rate.</Empty>}
          {d?.pairs.map((p) => {
            const role =
              flip?.buy.currency === p.currency
                ? 'Buy here'
                : flip?.sell.currency === p.currency
                  ? 'Sell here'
                  : '';
            return (
              <Box
                key={p.currency}
                data-testid={`flip-pair-${p.currency}`}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 0.5,
                  height: 40,
                  flexShrink: 0,
                  px: 1,
                  borderRadius: 'var(--ek-r-inner)',
                  bgcolor: role ? 'var(--ek-well)' : 'transparent',
                }}
              >
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Trunc variant="body2" sx={{ fontWeight: 700 }}>
                    {SHORT_NAME[p.currency] ?? currencyName(p.currency)}
                  </Trunc>
                  <Trunc
                    variant="caption"
                    color={role === 'Buy here' ? 'var(--ek-good)' : role ? 'var(--ek-bone)' : undefined}
                  >
                    {role || (p.volume > 0 ? ' ' : 'No trades today')}
                  </Trunc>
                </Box>
                <Typography
                  variant="body2"
                  noWrap
                  sx={{ ...num, width: 68, flexShrink: 0, textAlign: 'right', fontWeight: 700 }}
                >
                  {`${amountText(p.rate)} ${currencyShort(p.currency)}`}
                </Typography>
                <Typography
                  variant="body2"
                  noWrap
                  sx={{ ...num, width: 56, flexShrink: 0, textAlign: 'right' }}
                >
                  {amountText(p.value)}
                </Typography>
                <Typography
                  variant="body2"
                  noWrap
                  sx={{ ...num, width: 48, flexShrink: 0, textAlign: 'right' }}
                >
                  {amountText(p.volume)}
                </Typography>
              </Box>
            );
          })}
        </Box>
      </Box>

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Select
              value={pair}
              options={charts.map((c) => ({ value: c, label: `${SHORT_NAME[c] ?? currencyName(c)} market` }))}
              onChange={setPair}
              width="100%"
              testId="flip-chart-pair"
              disabled={!charts.length}
            />
          </Box>
          <Select value={range} options={RANGES} onChange={setRange} width={112} testId="flip-range" />
        </Box>
        <PairChart days={days} currency={pair} height={150} />
        <Typography variant="caption" noWrap sx={{ height: 18, color: 'text.secondary' }}>
          {`Rate in ${currencyShort(pair)} above, daily volume in div below`}
        </Typography>
      </Box>

      <RoundTripBox key={rowKey} detail={d} overview={overview} />
    </Box>
  );
}

/** Watched items with their spread now and since they were added. */
export function WatchList({
  view,
  costPct,
  compact,
  listHeight,
  onPick,
}: {
  view: WatchView | null;
  costPct: number;
  compact?: boolean;
  listHeight?: number;
  onPick?: (key: string) => void;
}) {
  const api = usePlugin(PLUGIN);
  const rows = view?.rows ?? [];
  return (
    <Box
      sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, flex: 1, minHeight: 0 }}
      data-testid="flip-watchlist"
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 24, px: 1 }}>
        <Box sx={{ width: 24, flexShrink: 0 }} />
        <Head tip="The watched item and when you added it" align="left">
          Item
        </Head>
        {!compact && (
          <Head tip="Change of the price since you added the item" width={72}>
            Price since
          </Head>
        )}
        <Head tip={`The net spread now, after three trades at ${costPct}% each`} width={64}>
          Spread
        </Head>
        <Head tip="Change of the net spread since you added the item, in percent points" width={72}>
          Since added
        </Head>
        <Box sx={{ width: 34, flexShrink: 0 }} />
      </Box>
      <Box sx={{ flex: listHeight ? undefined : 1, height: listHeight, minHeight: 0, overflowY: 'auto' }}>
        {view && rows.length === 0 && (
          <Empty>Nothing watched yet. Pick an item and press the star to watch it.</Empty>
        )}
        {rows.map((w) => (
          <WatchLine
            key={w.key}
            row={w}
            costPct={costPct}
            compact={compact}
            onPick={onPick}
            onRemove={() => void api.invoke('watch-remove', w.key)}
          />
        ))}
      </Box>
    </Box>
  );
}

function WatchLine({
  row,
  costPct,
  compact,
  onPick,
  onRemove,
}: {
  row: WatchRow;
  costPct: number;
  compact?: boolean;
  onPick?: (key: string) => void;
  onRemove: () => void;
}) {
  const added = new Date(row.addedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  const sub =
    row.value === null
      ? 'Not in the current data'
      : row.flip
        ? `Buy with ${currencyShort(row.flip.buy.currency)}, sell for ${currencyShort(row.flip.sell.currency)}, added ${added}`
        : `Added ${added}`;
  const tone = (n: number | null) =>
    n === null || Math.abs(n) < 0.05 ? 'text.secondary' : n > 0 ? 'var(--ek-good)' : 'var(--ek-crit)';
  return (
    <Box
      data-testid={`flip-watch-${row.key}`}
      role={onPick ? 'button' : undefined}
      tabIndex={onPick ? 0 : undefined}
      onClick={onPick ? () => onPick(row.key) : undefined}
      onKeyDown={onPick ? (e) => e.key === 'Enter' && onPick(row.key) : undefined}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        height: 44,
        px: 1,
        borderRadius: 'var(--ek-r-inner)',
        cursor: onPick ? 'pointer' : 'default',
        '&:hover': { bgcolor: onPick ? 'var(--ek-obs2)' : undefined },
      }}
    >
      <EntryIcon url={row.icon} size={24} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc variant="body2" sx={{ fontWeight: 700 }}>
          {row.name}
        </Trunc>
        <Trunc variant="caption">{sub}</Trunc>
      </Box>
      {!compact && (
        <Typography
          variant="body2"
          sx={{ ...num, width: 72, flexShrink: 0, textAlign: 'right', color: tone(row.valueChange) }}
        >
          {pctText(row.valueChange)}
        </Typography>
      )}
      <SpreadCell
        flip={row.flip}
        checked={row.value !== null && row.net !== null}
        costPct={costPct}
        width={64}
        testId={`flip-watch-spread-${row.key}`}
        empty="-"
      />
      <Typography
        variant="body2"
        data-testid={`flip-watch-change-${row.key}`}
        sx={{ ...num, width: 72, flexShrink: 0, textAlign: 'right', color: tone(row.netChange) }}
      >
        {row.netChange === null ? '-' : `${pctText(row.netChange).replace('%', '')} pt`}
      </Typography>
      <Box onClick={(e) => e.stopPropagation()} sx={{ flexShrink: 0 }}>
        <IconAction title={`Stop watching ${row.name}`} onClick={onRemove} testId={`flip-unwatch-${row.key}`}>
          <CloseRounded fontSize="small" />
        </IconAction>
      </Box>
    </Box>
  );
}
