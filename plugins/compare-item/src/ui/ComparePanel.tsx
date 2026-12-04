import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, ButtonBase, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import {
  IconAction,
  ItemName,
  Label,
  rarityColor,
  Trunc,
  usePluginData,
  usePluginEvent,
  useSettings,
} from '@divbelt/ui';
import { useState } from 'react';
import { formatDiff, formatValues } from '../shared/format';
import { PLUGIN } from '../shared/manifest';
import {
  DEFAULT_DISPLAY,
  SECTION_SETTING,
  type CompareResult,
  type DisplayOptions,
  type ItemLabel,
  type Section,
  type SlotComparison,
  type StatRow,
} from '../shared/types';

const ROW = 32;
const VALUE_WIDTH = 84;
const SECTIONS: Array<[Section, string]> = [
  ['defences', 'Defences'],
  ['weapon', 'Weapon damage'],
  ['requirements', 'Requirements'],
  ['mods', 'Stats'],
];

const newest = (a: CompareResult | null, b: CompareResult | null): CompareResult | null =>
  !a ? b : !b ? a : a.id >= b.id ? a : b;

/** Section settings with their defaults filled in. */
export function useDisplay(): DisplayOptions {
  const [values] = useSettings(PLUGIN);
  const pick = (k: keyof DisplayOptions) =>
    typeof values?.[k] === 'boolean' ? (values[k] as boolean) : DEFAULT_DISPLAY[k];
  return {
    showDefences: pick('showDefences'),
    showWeapon: pick('showWeapon'),
    showRequirements: pick('showRequirements'),
    showMods: pick('showMods'),
  };
}

/** An item name on one line, such as "Gale Tread, Iron Greaves", in its rarity color. */
export const itemText = (item: ItemLabel): string =>
  item.name ? `${item.name}, ${item.baseType}` : item.baseType;

/** The compare panel: the hovered item against the worn item of each slot it fits. */
export function ComparePanel({ close }: PanelProps) {
  const initial = usePluginData<CompareResult | null>(PLUGIN, 'current');
  const [pushed, setPushed] = useState<CompareResult | null>(null);
  usePluginEvent<CompareResult>(PLUGIN, 'result', setPushed);
  const r = newest(pushed, initial.data);
  const display = useDisplay();
  const [picked, setPicked] = useState<{ id: number; index: number } | null>(null);
  const index = picked && r && picked.id === r.id ? picked.index : (r?.preferred ?? 0);
  const slot = r?.state === 'done' ? (r.slots[index] ?? null) : null;

  return (
    <Box
      data-testid="compare-panel"
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', p: 2, gap: 1.5 }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: 48, flexShrink: 0 }}>
        <Box sx={{ flex: 1, minWidth: 0 }} data-testid="compare-hovered">
          {r?.hovered ? (
            <ItemName name={r.hovered.name} baseType={r.hovered.baseType} rarity={r.hovered.rarity} />
          ) : (
            <Typography variant="h3" noWrap>
              Compare item
            </Typography>
          )}
        </Box>
        <Box sx={{ alignSelf: 'flex-start', flexShrink: 0 }}>
          <IconAction title="Close" onClick={close} testId="compare-close">
            <CloseRounded fontSize="small" />
          </IconAction>
        </Box>
      </Box>

      {r?.state === 'done' ? (
        <>
          <SlotBar result={r} index={index} onPick={(i) => setPicked({ id: r.id, index: i })} />
          <WornLine result={r} slot={slot} />
          <Rows rows={slot?.rows ?? []} display={display} />
        </>
      ) : (
        <Message result={r} />
      )}
    </Box>
  );
}

function Message({ result: r }: { result: CompareResult | null }) {
  const text = !r
    ? 'Hover an item in the game and press the hotkey.'
    : r.state === 'loading'
      ? 'Reading the item'
      : (r.message ?? '');
  const tone = r?.state === 'error' ? 'var(--ek-crit)' : r?.state === 'saved' ? 'var(--ek-good)' : undefined;
  return (
    <Box
      data-testid="compare-message"
      data-state={r?.state ?? 'empty'}
      sx={{
        height: 56,
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        bgcolor: 'var(--ek-well)',
        borderRadius: 'var(--ek-r-inner)',
        px: 2,
      }}
    >
      <Trunc lines={2} color={tone ?? 'text.secondary'}>
        {text}
      </Trunc>
    </Box>
  );
}

function SlotBar({
  result: r,
  index,
  onPick,
}: {
  result: CompareResult;
  index: number;
  onPick: (i: number) => void;
}) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 32, flexShrink: 0 }}>
      <Box sx={{ display: 'flex', gap: 0.5, flexShrink: 0 }}>
        {r.slots.map((s, i) => (
          <ButtonBase
            key={s.slot}
            data-testid="compare-slot"
            aria-pressed={i === index}
            onClick={() => onPick(i)}
            sx={{
              height: 32,
              px: 1.5,
              borderRadius: 'var(--ek-radius)',
              fontSize: 13,
              fontWeight: 700,
              whiteSpace: 'nowrap',
              color: i === index ? 'text.primary' : 'text.secondary',
              bgcolor: i === index ? 'var(--ek-obs3)' : 'transparent',
              '&:hover': { bgcolor: i === index ? 'var(--ek-obs3)' : 'var(--ek-obs2)' },
            }}
          >
            {s.label}
          </ButtonBase>
        ))}
      </Box>
      <Box sx={{ flex: 1, minWidth: 0, textAlign: 'right' }} data-testid="compare-base">
        <Trunc variant="caption">{`Compared with ${r.baseLabel ?? ''}`}</Trunc>
      </Box>
    </Box>
  );
}

function WornLine({ result: r, slot }: { result: CompareResult; slot: SlotComparison | null }) {
  const hint = r.hint ?? slot?.hint ?? null;
  return (
    <Box
      sx={{
        height: 48,
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        bgcolor: 'var(--ek-well)',
        borderRadius: 'var(--ek-r-inner)',
        px: 2,
      }}
    >
      {slot?.worn ? (
        <>
          <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, flexShrink: 0 }}>
            Worn
          </Typography>
          <Box sx={{ flex: 1, minWidth: 0 }} data-testid="compare-worn">
            <Trunc sx={{ fontWeight: 700 }} color={rarityColor(slot.worn.rarity)}>
              {itemText(slot.worn)}
            </Trunc>
          </Box>
        </>
      ) : (
        <Box sx={{ flex: 1, minWidth: 0 }} data-testid="compare-hint">
          <Trunc lines={2} variant="caption" color="text.secondary">
            {hint ?? 'Nothing is worn in this slot.'}
          </Trunc>
        </Box>
      )}
    </Box>
  );
}

const valueCell = {
  width: VALUE_WIDTH,
  flexShrink: 0,
  textAlign: 'right',
  fontVariantNumeric: 'tabular-nums',
};

function Rows({ rows, display }: { rows: StatRow[]; display: DisplayOptions }) {
  const shown = SECTIONS.filter(([s]) => display[SECTION_SETTING[s]])
    .map(([s, title]) => [s, title, rows.filter((r) => r.section === s)] as const)
    .filter(([, , list]) => list.length > 0);
  return (
    <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 24, flexShrink: 0, px: 1 }}>
        <Typography variant="caption" sx={{ flex: 1, color: 'text.secondary', fontWeight: 700 }}>
          Stat
        </Typography>
        {['Hovered', 'Worn', 'Change'].map((h) => (
          <Typography
            key={h}
            variant="caption"
            sx={{ ...valueCell, color: 'text.secondary', fontWeight: 700 }}
          >
            {h}
          </Typography>
        ))}
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', pb: 1.5 }} data-testid="compare-rows">
        {shown.length === 0 && (
          <Typography variant="body2" color="text.secondary" sx={{ px: 1, py: 1 }}>
            Nothing to compare.
          </Typography>
        )}
        {shown.map(([s, title, list]) => (
          <Box key={s} data-testid={`compare-section-${s}`} sx={{ mb: 1 }}>
            <Box sx={{ px: 1, pt: 1 }}>
              <Label>{title}</Label>
            </Box>
            {list.map((row) => (
              <StatLine key={row.key} row={row} />
            ))}
          </Box>
        ))}
      </Box>
    </Box>
  );
}

function StatLine({ row }: { row: StatRow }) {
  const diff = formatDiff(row);
  const zero = diff === '' || /^0/.test(diff);
  const tone =
    zero || row.better === null ? 'text.secondary' : row.better ? 'var(--ek-good)' : 'var(--ek-crit)';
  return (
    <Box
      data-testid="compare-row"
      data-better={zero || row.better === null ? 'same' : String(row.better)}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        height: ROW,
        px: 1,
        borderRadius: 'var(--ek-r-inner)',
        '&:hover': { bgcolor: 'var(--ek-obs2)' },
      }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc>{row.text}</Trunc>
      </Box>
      <Typography
        noWrap
        variant="body2"
        sx={{ ...valueCell, fontWeight: 700 }}
        data-testid="compare-hovered-value"
      >
        {formatValues(row.hovered, row)}
      </Typography>
      <Typography
        noWrap
        variant="body2"
        sx={{ ...valueCell, color: 'text.secondary' }}
        data-testid="compare-worn-value"
      >
        {formatValues(row.worn, row)}
      </Typography>
      <Typography
        noWrap
        variant="body2"
        sx={{ ...valueCell, fontWeight: 800, color: tone }}
        data-testid="compare-diff"
      >
        {diff}
      </Typography>
    </Box>
  );
}
