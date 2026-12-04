import { Box, Typography } from '@mui/material';
import type { ModKind, ParsedMod, Rarity } from '@divbelt/item-parser';
import type { CurrencyUnit } from '@divbelt/economy';
import { ITEM } from '../theme/tokens';

const RARITY_COLOR: Record<Rarity, string> = {
  normal: ITEM.normal,
  magic: ITEM.magic,
  rare: ITEM.rare,
  unique: ITEM.unique,
  currency: ITEM.currency,
  gem: ITEM.gem,
  quest: ITEM.normal,
  other: ITEM.normal,
};

export const rarityColor = (r: Rarity): string => RARITY_COLOR[r];

const MOD_COLOR: Partial<Record<ModKind, string>> = {
  rune: ITEM.rune,
  fractured: ITEM.fractured,
  desecrated: ITEM.desecrated,
  enchant: ITEM.magic,
};

/** An item's name lines in its rarity color, on a neutral surface. */
export function ItemName({
  name,
  baseType,
  rarity,
}: {
  name: string | null;
  baseType: string;
  rarity: Rarity;
}) {
  const color = rarityColor(rarity);
  return (
    <Box sx={{ minWidth: 0 }}>
      {name && (
        <Typography variant="h3" noWrap sx={{ color }} title={name}>
          {name}
        </Typography>
      )}
      <Typography
        variant={name ? 'body2' : 'h3'}
        noWrap
        sx={{ color, fontWeight: name ? 600 : 800 }}
        title={baseType}
      >
        {baseType}
      </Typography>
    </Box>
  );
}

/** One mod line; rune, fractured and desecrated lines use the game's colors. */
export function ModLine({ mod, dim }: { mod: Pick<ParsedMod, 'text' | 'kind'>; dim?: boolean }) {
  return (
    <Typography
      variant="body2"
      sx={{ color: dim ? 'text.secondary' : (MOD_COLOR[mod.kind] ?? ITEM.magic), lineHeight: 1.45 }}
    >
      {mod.text}
    </Typography>
  );
}

const UNIT_LABEL: Record<CurrencyUnit, string> = { divine: 'div', exalted: 'ex', chaos: 'c' };

/** A price with its unit, the number in tabular digits so lists line up. */
export function Price({
  amount,
  unit,
  title,
  size = 'body1',
}: {
  amount: string;
  unit: CurrencyUnit;
  title?: string;
  size?: 'body1' | 'h2' | 'h3';
}) {
  return (
    <Typography
      variant={size}
      component="span"
      title={title}
      sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
    >
      {amount}
      <Box component="span" sx={{ ml: 0.5, color: ITEM.currency, fontWeight: 700, fontSize: '0.8em' }}>
        {UNIT_LABEL[unit]}
      </Box>
    </Typography>
  );
}

/** A small line chart of a cumulative percent-change series, green when it ends above zero. */
export function Sparkline({
  values,
  width = 96,
  height = 28,
}: {
  values: Array<number | null>;
  width?: number;
  height?: number;
}) {
  const pts = values
    .map((v, i) => [i, v] as const)
    .filter((p): p is readonly [number, number] => p[1] !== null);
  if (pts.length < 2) return <Box sx={{ width, height }} />;
  const ys = pts.map((p) => p[1]);
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const span = hi - lo || 1;
  const maxX = values.length - 1 || 1;
  const d = pts
    .map(
      ([x, y], i) =>
        `${i ? 'L' : 'M'}${((x / maxX) * (width - 2) + 1).toFixed(1)},${(height - 2 - ((y - lo) / span) * (height - 4)).toFixed(1)}`,
    )
    .join(' ');
  const up = ys[ys.length - 1]! >= 0;
  return (
    <svg width={width} height={height} role="img" aria-label="price trend">
      <path
        d={d}
        fill="none"
        stroke={up ? 'var(--ek-good)' : 'var(--ek-crit)'}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
    </svg>
  );
}
