import { Box, Tooltip, Typography } from '@mui/material';
import { Trunc } from '@divbelt/ui';
import { displayFor, formatAmount } from '../shared/pricing';
import type { PricedReward, ScanResult, UnitInfo, UnitKey } from '../shared/types';

/** Width of the price slot in a list row, in px. */
export const PRICE_W = 96;
const ROW_H = 32;

const unitOf = (units: UnitInfo[], key: UnitKey) => units.find((u) => u.key === key);

/** The text a tooltip shows for a price: the exact value in divine orbs. */
export function priceTitle(r: PricedReward): string {
  if (r.status === 'no-price') return 'A random item, so it has no single price';
  if (r.status === 'unknown') return 'Not found in the price list';
  const each = r.count > 1 ? ` (${formatAmount(r.eachDivine ?? 0)} each)` : '';
  const matched = r.matched ? `. Priced as ${r.matched}` : '';
  return `${formatAmount(r.totalDivine ?? 0)} divine orbs${each}${matched}`;
}

/** An amount with its currency icon, or the unit label when there is no icon. */
export function Amount({
  amount,
  unit,
  units,
  size = 18,
}: {
  amount: string;
  unit: UnitKey;
  units: UnitInfo[];
  size?: number;
}) {
  const u = unitOf(units, unit);
  return (
    <Box
      component="span"
      sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, whiteSpace: 'nowrap', minWidth: 0 }}
    >
      <Box component="span" sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>
        {amount}
      </Box>
      {u?.icon ? (
        <Box
          component="img"
          src={u.icon}
          alt={u.name}
          title={u.name}
          sx={{ width: size, height: size, objectFit: 'contain', flexShrink: 0 }}
        />
      ) : (
        <Box component="span" sx={{ color: 'var(--ek-item-currency)', fontWeight: 700, fontSize: '0.8em' }}>
          {u?.label ?? unit}
        </Box>
      )}
    </Box>
  );
}

/** The price of one reward, or a dim word when it has none. */
export function RewardPrice({ reward, units }: { reward: PricedReward; units: UnitInfo[] }) {
  return (
    <Tooltip title={priceTitle(reward)} placement="top">
      <Typography
        variant="body2"
        component="span"
        data-testid="rune-price"
        sx={{ display: 'inline-flex', color: reward.display ? 'text.primary' : 'text.secondary' }}
      >
        {reward.display ? (
          <Amount amount={reward.display.amount} unit={reward.display.unit} units={units} />
        ) : reward.status === 'no-price' ? (
          'No price'
        ) : (
          'Unknown'
        )}
      </Typography>
    </Tooltip>
  );
}

/** Rewards by value, the most valuable first, then those without a price in row order. */
export function ranked(rewards: PricedReward[]): PricedReward[] {
  return [...rewards]
    .map((r, i) => ({ r, i }))
    .sort((a, b) => (a.r.rank ?? Infinity) - (b.r.rank ?? Infinity) || a.i - b.i)
    .map((x) => x.r);
}

/** Fill of the best row: warm when it is worth a divine orb or more. */
export const bestFill = (high: boolean): string =>
  high
    ? 'color-mix(in srgb, var(--ek-warn) 22%, transparent)'
    : 'color-mix(in srgb, var(--ek-bone) 12%, transparent)';

/** The rewards of a scan as fixed-height rows: icon, name, count and price. */
export function RewardList({ scan, max }: { scan: ScanResult; max?: number }) {
  const list = ranked(scan.rewards);
  return (
    <Box
      data-testid="rune-list"
      sx={{ maxHeight: max === undefined ? undefined : max * ROW_H, overflowY: 'auto' }}
    >
      {list.map((r, i) => (
        <Box
          key={`${r.row}-${r.name}-${i}`}
          data-testid="rune-list-row"
          data-best={r.best ? 'true' : undefined}
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            height: ROW_H,
            px: 1,
            borderRadius: 'var(--ek-r-inner)',
            bgcolor: r.best ? bestFill(scan.highValue) : 'transparent',
          }}
        >
          <Box sx={{ width: 22, height: 22, flexShrink: 0, display: 'flex', alignItems: 'center' }}>
            {r.icon && (
              <Box component="img" src={r.icon} alt="" sx={{ width: 22, height: 22, objectFit: 'contain' }} />
            )}
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Trunc variant="body2" color={r.status === 'priced' ? 'var(--ek-item-currency)' : undefined}>
              {r.name}
            </Trunc>
          </Box>
          <Typography
            variant="body2"
            sx={{
              width: 40,
              flexShrink: 0,
              textAlign: 'right',
              color: 'text.secondary',
              fontVariantNumeric: 'tabular-nums',
              fontWeight: 700,
            }}
          >
            {`${r.count}x`}
          </Typography>
          <Box sx={{ width: PRICE_W, flexShrink: 0, display: 'flex', justifyContent: 'flex-end' }}>
            <RewardPrice reward={r} units={scan.units} />
          </Box>
        </Box>
      ))}
    </Box>
  );
}

/** The total of a scan in the most readable unit. */
export function Total({ scan }: { scan: ScanResult }) {
  const shown = scan.totalDivine > 0 ? displayFor('', 1, scan.totalDivine, scan.units) : null;
  if (!shown)
    return (
      <Typography variant="body2" color="text.secondary" component="span">
        No total
      </Typography>
    );
  return (
    <Tooltip title={`${formatAmount(scan.totalDivine)} divine orbs in all`} placement="top">
      <Typography variant="body2" component="span" data-testid="rune-total" sx={{ display: 'inline-flex' }}>
        <Amount amount={shown.amount} unit={shown.unit} units={scan.units} />
      </Typography>
    </Tooltip>
  );
}
