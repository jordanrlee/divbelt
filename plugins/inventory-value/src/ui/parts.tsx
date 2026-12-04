import { Box, Typography } from '@mui/material';
import { formatPrice, type CurrencyUnit } from '@divbelt/economy';
import { Price, rarityColor, Trunc } from '@divbelt/ui';
import { useEffect, useState } from 'react';
import { displayName } from '../shared/scan';
import type { Rates, ScanItem } from '../shared/types';

export const PLUGIN = 'inventory-value';

/** A count with its word, singular for one: "1 item", "3 items". */
export const plural = (n: number, word: string): string =>
  `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;

/** A divine value in a fixed-width slot, right-aligned unless told otherwise; "No price" when null. */
export function Value({
  divine,
  rates,
  unit,
  width,
  size = 'body1',
  align = 'right',
  testId,
}: {
  divine: number | null;
  rates: Rates;
  unit: CurrencyUnit | 'auto';
  width: number;
  size?: 'body1' | 'h2' | 'h3';
  align?: 'left' | 'right';
  testId?: string;
}) {
  const f = divine === null ? null : formatPrice(divine, rates, unit);
  return (
    <Box
      data-testid={testId}
      sx={{ width, flexShrink: 0, textAlign: align, whiteSpace: 'nowrap', overflow: 'hidden' }}
    >
      {f ? (
        <Price amount={f.amount} unit={f.unit} size={size} title={`${(divine ?? 0).toFixed(4)} divine`} />
      ) : (
        <Typography variant="caption" color="text.secondary">
          No price
        </Typography>
      )}
    </Box>
  );
}

/** An item's one-line name in its rarity color. */
export function ItemLine({ item, variant = 'body2' }: { item: ScanItem; variant?: 'body2' | 'caption' }) {
  const label = item.corrupted ? `${displayName(item)} (corrupted)` : displayName(item);
  return (
    <Box sx={{ flex: 1, minWidth: 0 }}>
      <Trunc variant={variant} color={rarityColor(item.rarity)} sx={{ fontWeight: 700 }}>
        {label}
      </Trunc>
    </Box>
  );
}

/** A count such as "x20" in a fixed-width slot. */
export function CountText({ count, width }: { count: number; width: number }) {
  return (
    <Typography
      variant="caption"
      color="text.secondary"
      sx={{ width, flexShrink: 0, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}
      noWrap
    >
      {`x${count.toLocaleString()}`}
    </Typography>
  );
}

/** The wall clock, ticking every interval so age text stays current. */
export function useNow(intervalMs = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}
