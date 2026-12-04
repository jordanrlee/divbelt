import { Box, Tooltip, Typography } from '@mui/material';
import type { ItemView, ModView } from '@divbelt/crafting';
import { formatPrice } from '@divbelt/economy';
import { Chip, Empty, ItemName, Label, Price, Trunc } from '@divbelt/ui';
import type { KeyboardEvent, ReactNode } from 'react';
import { pct, tierTag } from '../shared/format';
import type { LineChance, OddsView, OutcomeRow, PriceInfo } from '../shared/types';

const MOD_COLOR = (m: ModView): string =>
  m.desecrated
    ? 'var(--ek-item-desecrated)'
    : m.fractured
      ? 'var(--ek-item-fractured)'
      : 'var(--ek-item-magic)';

const RARITY_WORD = { normal: 'Normal', magic: 'Magic', rare: 'Rare', unique: 'Unique' } as const;

/** Space the item block keeps for mod rows, so the card never changes height. */
const MOD_ROWS = 6;
const ROW = 30;

/** The item on a neutral well: name in its rarity color, facts, and up to six mod lines in game colors. */
export function ItemBlock({ view, name }: { view: ItemView; name: string | null }) {
  const tierTitle = (m: ModView) =>
    m.hidden
      ? 'Unrevealed desecrated mod'
      : `${m.affix === 'prefix' ? 'Prefix' : 'Suffix'}, tier ${m.tier ?? '?'} of ${m.tierCount ?? '?'}, mod level ${m.level ?? '?'}`;
  return (
    <Box data-testid="craft-item" sx={{ bgcolor: 'var(--ek-well)', borderRadius: 'var(--ek-r-inner)', p: 2 }}>
      <ItemName name={name} baseType={view.base} rarity={view.rarity} />
      <Box sx={{ display: 'flex', gap: 0.75, mt: 1, height: 22, overflow: 'hidden' }}>
        <Chip>{RARITY_WORD[view.rarity]}</Chip>
        <Chip>{`Item level ${view.itemLevel}`}</Chip>
        <Chip>{`Prefixes ${view.prefixes.used}/${view.prefixes.max}`}</Chip>
        <Chip>{`Suffixes ${view.suffixes.used}/${view.suffixes.max}`}</Chip>
        {view.corrupted && <Chip tone="crit">Corrupted</Chip>}
      </Box>
      <Box sx={{ mt: 1.5, height: MOD_ROWS * ROW, overflowY: 'auto' }}>
        {view.mods.length === 0 && (
          <Typography variant="body2" color="text.secondary" sx={{ lineHeight: `${ROW}px` }}>
            No mods
          </Typography>
        )}
        {view.mods.map((m) => (
          <Box
            key={m.index}
            data-testid="craft-mod"
            sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: ROW }}
          >
            <Tooltip title={tierTitle(m)}>
              <Typography
                variant="caption"
                sx={{ width: 32, flexShrink: 0, fontWeight: 700, color: 'text.secondary' }}
              >
                {tierTag(m.affix, m.tier)}
              </Typography>
            </Tooltip>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Trunc color={MOD_COLOR(m)}>{m.lines.join(', ')}</Trunc>
            </Box>
            <Typography
              variant="caption"
              color="text.secondary"
              noWrap
              sx={{ width: 96, flexShrink: 0, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}
            >
              {m.fractured ? 'Fractured' : m.range}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

/** Says whether the chances rest on game data alone or on estimates, with the notes on hover. */
export function BasisChip({
  estimate,
  notes,
  weightNote,
}: {
  estimate: boolean;
  notes: string[];
  weightNote: string;
}) {
  const title = [...notes, weightNote].join(' ');
  return estimate ? (
    <Chip tone="warn" title={title}>
      Estimate
    </Chip>
  ) : (
    <Chip title={title}>Game data</Chip>
  );
}

/** A price in the user's unit; a dash when there is no price. */
export function Money({ divine, prices }: { divine: number | null; prices: PriceInfo | null }) {
  if (divine === null || !prices?.rates) return <Typography color="text.secondary">-</Typography>;
  const f = formatPrice(divine, prices.rates, prices.unit);
  return <Price amount={f.amount} unit={f.unit} title={`${f.value}`} />;
}

const NUM_SX = { width: 72, flexShrink: 0, textAlign: 'right', fontVariantNumeric: 'tabular-nums' } as const;

function ChanceLine({ label, p, testId }: { label: string; p: number; testId?: string }) {
  return (
    <Box data-testid={testId} sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: 30 }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc>{label}</Trunc>
      </Box>
      <Typography variant="body2" sx={{ ...NUM_SX, fontWeight: 700 }}>
        {pct(p)}
      </Typography>
    </Box>
  );
}

function FamilyLine({ row }: { row: OutcomeRow }) {
  const best = row.tiers[0];
  const tiers = row.tiers.map((t) => `T${t.tier} ${t.name}: ${pct(t.p)}`).join('\n');
  return (
    <Tooltip title={<Box sx={{ whiteSpace: 'pre-line' }}>{tiers}</Box>} placement="left">
      <Box data-testid="craft-outcome" sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: 30 }}>
        <Typography
          variant="caption"
          sx={{ width: 20, flexShrink: 0, fontWeight: 700, color: 'text.secondary' }}
        >
          {row.affix === 'prefix' ? 'P' : 'S'}
        </Typography>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Trunc color={row.desecrated ? 'var(--ek-ash)' : undefined}>{row.label}</Trunc>
        </Box>
        <Typography variant="body2" color="text.secondary" sx={NUM_SX}>
          {best ? pct(best.p) : ''}
        </Typography>
        <Typography variant="body2" sx={{ ...NUM_SX, fontWeight: 700 }}>
          {pct(row.p)}
        </Typography>
      </Box>
    </Tooltip>
  );
}

function Lines({ title, items }: { title: string; items: LineChance[] }) {
  if (!items.length) return null;
  return (
    <Box sx={{ mb: 1.5 }}>
      <Label>{title}</Label>
      {items.map((r, i) => (
        <ChanceLine key={i} label={r.label} p={r.p} testId="craft-line" />
      ))}
    </Box>
  );
}

function Families({ title, rows, head }: { title: string; rows: OutcomeRow[]; head?: string }) {
  if (!rows.length) return null;
  return (
    <Box sx={{ mb: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1.5 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Label>{head ? `${title}: ${head}` : title}</Label>
        </Box>
        <Typography variant="caption" color="text.secondary" sx={{ ...NUM_SX, fontWeight: 700 }}>
          Top tier
        </Typography>
        <Typography variant="caption" color="text.secondary" sx={{ ...NUM_SX, fontWeight: 700 }}>
          Any tier
        </Typography>
      </Box>
      {rows.map((r) => (
        <FamilyLine key={r.key} row={r} />
      ))}
    </Box>
  );
}

const sideText = (o: OddsView): string =>
  o.addCount > 1
    ? `${o.addCount} mods, on average ${Number(o.sides.prefix.toFixed(2))} prefixes`
    : `prefix ${pct(o.sides.prefix)}, suffix ${pct(o.sides.suffix)}`;

/** Every outcome of one action: removals, fractures, the hidden side, added families and offers. */
export function OutcomeList({ odds, empty }: { odds: OddsView | null; empty?: ReactNode }) {
  if (!odds) return <Empty>{empty ?? 'Pick a currency.'}</Empty>;
  if (!odds.allowed)
    return (
      <Box data-testid="craft-reasons">
        {odds.reasons.map((r) => (
          <Typography key={r} variant="body2" color="text.secondary" sx={{ lineHeight: '30px' }}>
            {r}
          </Typography>
        ))}
      </Box>
    );
  const desecrate = !odds.adds.length && !odds.offers.length && odds.sides.prefix + odds.sides.suffix > 0;
  return (
    <Box data-testid="craft-outcomes">
      <Lines title="Removes" items={odds.removes} />
      <Lines title="Fractures" items={odds.fractures} />
      {desecrate && (
        <Lines
          title="Unrevealed desecrated mod"
          items={[
            { label: 'Prefix', p: odds.sides.prefix },
            { label: 'Suffix', p: odds.sides.suffix },
          ]}
        />
      )}
      {odds.rerolls && (
        <Typography variant="body2" color="text.secondary" sx={{ lineHeight: '30px' }}>
          Every value rerolls within its range. Fractured mods keep their values.
        </Typography>
      )}
      <Families title="Adds" head={sideText(odds)} rows={odds.adds} />
      <Families title="Offered" rows={odds.offers} />
    </Box>
  );
}

/** Keyboard and pointer behavior of a selectable row. */
export const pressable = (onPress: () => void) => ({
  role: 'button',
  tabIndex: 0,
  onClick: onPress,
  onKeyDown: (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onPress();
    }
  },
});

export const rowSx = (selected: boolean) => ({
  display: 'flex',
  alignItems: 'center',
  gap: 1,
  height: 36,
  px: 1.5,
  borderRadius: 'var(--ek-r-inner)',
  cursor: 'pointer',
  outline: 'none',
  bgcolor: selected ? 'var(--ek-obs3)' : 'transparent',
  '&:hover': { bgcolor: selected ? 'var(--ek-obs3)' : 'var(--ek-obs2)' },
  '&:focus-visible': { bgcolor: 'var(--ek-obs3)' },
});
