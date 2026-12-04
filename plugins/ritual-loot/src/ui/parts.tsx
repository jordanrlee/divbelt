import { Box, LinearProgress, Typography } from '@mui/material';
import { formatPrice } from '@divbelt/economy';
import { Empty, invoke, Price, Trunc, usePluginData } from '@divbelt/ui';
import { useEffect, useState } from 'react';
import { totalValue } from '../shared/pricing';
import { PLUGIN, type ResultItem, type ScanView, type Tier } from '../shared/types';

export const useScanView = () => usePluginData<ScanView>(PLUGIN, 'view', [], ['changed']);

const icons = new Map<string, Promise<string | null>>();

/** The data URL of an item's art, loaded once per session. */
export function useIcon(path: string): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    let p = icons.get(path);
    if (!p) {
      p = (invoke('plugin:invoke', PLUGIN, 'icon', [path]) as Promise<string | null>).catch(() => null);
      icons.set(path, p);
    }
    void p.then((u) => alive && setUrl(u));
    return () => {
      alive = false;
    };
  }, [path]);
  return url;
}

export const TIER_COLOR: Record<Tier, string> = { divine: 'var(--ek-warn)', valuable: 'var(--ek-good)' };

const NAME_COLOR = {
  Unique: 'var(--ek-item-unique)',
  Omen: 'var(--ek-item-currency)',
  Ritual: 'var(--ek-item-currency)',
};

const ROW_H = 56;
const ICON = 40;
const PRICE_W = 76;

function ItemIcon({ path }: { path: string }) {
  const url = useIcon(path);
  return (
    <Box
      sx={{
        width: ICON,
        height: ICON,
        flexShrink: 0,
        borderRadius: '12px',
        bgcolor: 'var(--ek-well)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {url && (
        <Box component="img" src={url} alt="" sx={{ maxWidth: 34, maxHeight: 34, objectFit: 'contain' }} />
      )}
    </Box>
  );
}

const UNIT = { divine: 'div', exalted: 'ex', chaos: 'c' } as const;

const percent = (v: number) => `${Math.round(v * 100)}%`;

/** The second line of a row: kind, footprint and how sure the match is. */
export function detailOf(it: ResultItem): string {
  const kind = it.category === 'Unique' ? 'Unique' : it.category === 'Omen' ? 'Omen' : 'Ritual item';
  if (!it.confident) {
    const others = it.alternatives.length ? `, or ${it.alternatives.join(' or ')}` : '';
    return `Not sure, ${percent(it.confidence)}${others}`;
  }
  return `${kind}, ${it.cells.w}x${it.cells.h}, ${percent(it.confidence)} sure`;
}

function PriceSlot({ it, view }: { it: ResultItem; view: ScanView }) {
  if (it.value === null || !view.rates)
    return (
      <Typography variant="caption" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
        No price
      </Typography>
    );
  const p = formatPrice(it.value, view.rates, view.unit);
  return (
    <Box sx={{ color: it.tier ? TIER_COLOR[it.tier] : 'text.primary' }}>
      <Price amount={p.amount} unit={p.unit} title={`${p.value} ${p.unit}`} size="body1" />
    </Box>
  );
}

/** One found reward: art, name, detail and price, at a fixed height. */
export function ResultRow({ it, view }: { it: ResultItem; view: ScanView }) {
  return (
    <Box
      data-testid="ritual-row"
      data-tier={it.tier ?? 'none'}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.25,
        height: ROW_H,
        px: 1,
        borderRadius: '12px',
        bgcolor: it.tier ? 'var(--ek-obs2)' : 'transparent',
      }}
    >
      <ItemIcon path={it.icon} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc sx={{ fontWeight: 700 }} color={it.confident ? NAME_COLOR[it.category] : 'var(--ek-ash)'}>
          {it.name}
        </Trunc>
        <Trunc variant="caption" color="text.secondary">
          {detailOf(it)}
        </Trunc>
      </Box>
      <Box sx={{ width: PRICE_W, flexShrink: 0, display: 'flex', justifyContent: 'flex-end' }}>
        <PriceSlot it={it} view={view} />
      </Box>
    </Box>
  );
}

/** The line under a title: the step, the outcome or the total. */
export function statusText(view: ScanView | null): string {
  if (!view || view.state === 'idle') return 'Open the ritual reward window and press the scan key';
  if (view.message) return view.message;
  const n = view.items.length;
  const total = totalValue(view.items);
  const p = total > 0 && view.rates ? formatPrice(total, view.rates, view.unit) : null;
  const worth = p ? `, about ${p.amount} ${UNIT[p.unit]}` : '';
  return `${n} ${n === 1 ? 'reward' : 'rewards'}${worth}`;
}

/** Progress while a scan runs; keeps its height when idle so nothing below moves. */
export function ScanProgress({ view }: { view: ScanView | null }) {
  const working = view?.state === 'working';
  const p = view?.progress;
  return (
    <LinearProgress
      data-testid="ritual-progress"
      variant={p && p.total > 0 ? 'determinate' : 'indeterminate'}
      value={p && p.total > 0 ? (p.done / p.total) * 100 : 0}
      sx={{ height: 4, borderRadius: 2, visibility: working ? 'visible' : 'hidden' }}
    />
  );
}

/** The found rewards in a scrolling box, or a plain line when there are none. */
export function ResultList({ view }: { view: ScanView | null }) {
  const items = view?.items ?? [];
  return (
    <Box
      sx={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 0.5 }}
    >
      {items.length === 0 ? (
        <Empty fill>
          {view?.state === 'working' ? 'Scanning' : view?.state === 'error' ? 'No results' : 'No rewards yet'}
        </Empty>
      ) : (
        items.map((it) => <ResultRow key={it.key} it={it} view={view!} />)
      )}
    </Box>
  );
}
