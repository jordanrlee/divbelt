import CloseRounded from '@mui/icons-material/CloseRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { Box, Button, Checkbox, InputBase, Tooltip, Typography } from '@mui/material';
import { formatPrice, type CurrencyUnit } from '@divbelt/economy';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import type { SearchSpec } from '@divbelt/trade';
import {
  Chip,
  Empty,
  IconAction,
  ItemName,
  Price,
  Sparkline,
  Trunc,
  usePlugin,
  usePluginData,
  usePluginEvent,
  type Tone,
} from '@divbelt/ui';
import { useState } from 'react';
import type { PriceResult } from '../shared/types';

const PLUGIN = 'price-check';

const age = (iso: string | null) => {
  if (!iso) return '';
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} h` : `${Math.round(h / 24)} d`;
};

/** The same price in the other common unit, such as "about 540 exalted" for one divine. */
function otherUnit(divine: number, rates: { exalted: number; chaos: number }, shown: CurrencyUnit): string {
  if (!rates.exalted) return '';
  const other: CurrencyUnit = shown === 'divine' ? 'exalted' : 'divine';
  const f = formatPrice(divine, rates, other);
  return `about ${f.amount} ${other}`;
}

const CONFIDENCE: Record<string, Tone> = { high: 'good', medium: 'warn', low: 'crit' };

/** The price check result: item, price, editable filters and the cheapest listings. */
export function PricePanel({ close }: PanelProps) {
  const api = usePlugin(PLUGIN);
  const initial = usePluginData<PriceResult | null>(PLUGIN, 'current');
  const [pushed, setPushed] = useState<PriceResult | null>(null);
  usePluginEvent<PriceResult>(PLUGIN, 'result', setPushed);
  const r = newest(pushed, initial.data);
  const item = r?.item;
  const fmt = (divine: number) =>
    formatPrice(divine, r?.rates ?? { exalted: 0, chaos: 0 }, r?.unit ?? 'auto');
  const main = r?.ninja?.value ?? r?.trade?.estimate?.divine ?? null;
  const perUnit = item?.stack && item.stack > 1 ? item.stack : null;

  return (
    <Box
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', p: 2, gap: 1.5 }}
      data-testid="price-panel"
    >
      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, minHeight: 44 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          {item ? (
            <ItemName name={item.name} baseType={item.baseType} rarity={item.rarity} />
          ) : (
            <Typography variant="h3">Price check</Typography>
          )}
        </Box>
        <IconAction title="Close" onClick={close} testId="price-close">
          <CloseRounded fontSize="small" />
        </IconAction>
      </Box>

      <Box
        sx={{
          minHeight: 76,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          bgcolor: 'var(--ek-well)',
          borderRadius: 'var(--ek-r-inner)',
          px: 2,
          py: 1.25,
        }}
      >
        {r?.state === 'loading' && !main && (
          <Typography variant="body2" color="text.secondary" data-testid="price-loading">
            Looking up prices
          </Typography>
        )}
        {r?.state === 'error' && !main && (
          <Typography variant="body2" sx={{ color: 'var(--ek-crit)' }} data-testid="price-error">
            {r.error}
          </Typography>
        )}
        {r?.state === 'done' && main === null && (
          <Typography variant="body2" color="text.secondary" data-testid="price-none">
            {r.trade && r.trade.total === 0
              ? 'No price: nothing listed matches these filters.'
              : 'No price found for this item.'}
          </Typography>
        )}
        {main !== null && r && (
          <>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
              <Box data-testid="price-value">
                <Price size="h2" {...fmt(main)} title={`${main.toFixed(4)} divine`} />
              </Box>
              {r.ninja && <Sparkline values={r.ninja.sparkline} />}
              <Box sx={{ flex: 1 }} />
              {r.trade?.estimate && (
                <Chip
                  tone={CONFIDENCE[r.trade.estimate.confidence] ?? 'dim'}
                >{`${r.trade.estimate.confidence} confidence`}</Chip>
              )}
              {r.ninja?.change !== null && r.ninja?.change !== undefined && (
                <Chip
                  tone={r.ninja.change >= 0 ? 'good' : 'crit'}
                >{`${r.ninja.change > 0 ? '+' : ''}${Math.round(r.ninja.change)}% week`}</Chip>
              )}
            </Box>
            <Trunc variant="caption">
              {[
                r.trade?.estimate
                  ? `From ${r.trade.estimate.basis} of ${r.trade.total} listings`
                  : r.ninja
                    ? 'poe.ninja'
                    : '',
                otherUnit(main, r.rates, fmt(main).unit),
                perUnit
                  ? `${perUnit} in stack: ${fmt(main * perUnit).amount} ${fmt(main * perUnit).unit}`
                  : '',
                r.error && r.state === 'done' ? r.error : '',
              ]
                .filter(Boolean)
                .join(', ')}
            </Trunc>
          </>
        )}
      </Box>

      {r?.spec && (
        <Filters
          key={`${r.id}-${r.spec.stats.map((f) => `${f.enabled}${f.min}`).join()}`}
          initial={r.spec}
          busy={r.state === 'loading'}
          tradeUrl={r.trade?.url ?? null}
          onSearch={(spec) => void api.invoke('research', spec)}
          onOpen={(url) => void api.invoke('open-trade', url)}
        />
      )}

      {r?.trade && (
        <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', gap: 0.75 }}>
          <Typography variant="caption" sx={{ fontWeight: 700 }}>
            Cheapest listings
          </Typography>
          <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }} data-testid="price-listings">
            {r.trade.listings.length === 0 && (
              <Empty>No one is selling a match right now. Turn off a filter and search again.</Empty>
            )}
            {r.trade.listings.map((l, i) => (
              <Box
                key={i}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  height: 28,
                  px: 1,
                  gap: 1,
                  borderRadius: '8px',
                  '&:nth-of-type(odd)': { bgcolor: 'var(--ek-well)' },
                }}
              >
                <Typography
                  variant="body2"
                  sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', width: 120 }}
                  noWrap
                >
                  {`${l.amount} ${l.currency}`}
                </Typography>
                <Typography variant="caption" sx={{ flex: 1, fontVariantNumeric: 'tabular-nums' }} noWrap>
                  {l.divine !== null && fmt(l.divine).unit !== l.currency
                    ? `${fmt(l.divine).amount} ${fmt(l.divine).unit}`
                    : ''}
                </Typography>
                <Typography variant="caption" sx={{ width: 48, textAlign: 'right' }}>
                  {age(l.indexed)}
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>
      )}

      <Box sx={{ flex: r?.trade ? 0 : 1 }} />
      <Trunc variant="caption">{r ? `${r.league}` : ''}</Trunc>
    </Box>
  );
}

const newest = (a: PriceResult | null, b: PriceResult | null): PriceResult | null =>
  !a ? b : !b ? a : a.id >= b.id ? a : b;

/** The editable stat filters; local edits reset when a new search result arrives. */
function Filters({
  initial,
  busy,
  tradeUrl,
  onSearch,
  onOpen,
}: {
  initial: SearchSpec;
  busy: boolean;
  tradeUrl: string | null;
  onSearch: (spec: SearchSpec) => void;
  onOpen: (url: string) => void;
}) {
  const [spec, setSpec] = useState(initial);
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
      <Typography variant="caption" sx={{ fontWeight: 700 }}>
        Search filters
      </Typography>
      <Box
        sx={{
          maxHeight: 168,
          overflowY: 'auto',
          bgcolor: 'var(--ek-well)',
          borderRadius: 'var(--ek-r-inner)',
          py: 0.5,
        }}
        data-testid="price-filters"
      >
        {spec.stats.length === 0 && (
          <Box sx={{ px: 1.5, py: 1, color: 'text.secondary', fontSize: 13 }}>No searchable mods</Box>
        )}
        {spec.stats.map((f, i) => (
          <Box key={f.id} sx={{ display: 'flex', alignItems: 'center', gap: 0.5, height: 32, pr: 1 }}>
            <Checkbox
              size="small"
              checked={f.enabled}
              onChange={(_e, v) =>
                setSpec({ ...spec, stats: spec.stats.map((x, j) => (j === i ? { ...x, enabled: v } : x)) })
              }
              slotProps={{ input: { 'aria-label': f.text } as Record<string, string> }}
            />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Trunc variant="body2" color={f.enabled ? undefined : 'text.secondary'}>
                {f.text}
              </Trunc>
            </Box>
            <Tooltip title="Minimum">
              <InputBase
                value={f.min ?? ''}
                onChange={(e) => {
                  const n = e.target.value === '' ? null : Number(e.target.value);
                  if (n === null || Number.isFinite(n))
                    setSpec({ ...spec, stats: spec.stats.map((x, j) => (j === i ? { ...x, min: n } : x)) });
                }}
                inputProps={{ inputMode: 'decimal', 'aria-label': `Minimum for ${f.text}` }}
                sx={{
                  width: 56,
                  height: 26,
                  px: 1,
                  fontSize: 13,
                  bgcolor: 'var(--ek-control)',
                  borderRadius: '8px',
                  '& input': { textAlign: 'right', p: 0 },
                }}
              />
            </Tooltip>
          </Box>
        ))}
      </Box>
      <Box sx={{ display: 'flex', gap: 1 }}>
        <Button
          size="small"
          variant="contained"
          startIcon={<SearchRounded />}
          disabled={busy}
          onClick={() => onSearch(spec)}
          data-testid="price-research"
        >
          Search again
        </Button>
        <Button
          size="small"
          variant="outlined"
          startIcon={<OpenInNewRounded />}
          disabled={!tradeUrl}
          sx={{ visibility: tradeUrl ? 'visible' : 'hidden' }}
          onClick={() => tradeUrl && onOpen(tradeUrl)}
        >
          Open on trade site
        </Button>
      </Box>
    </Box>
  );
}
