import AddRounded from '@mui/icons-material/AddRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import { Box, Button, Tooltip, Typography } from '@mui/material';
import type { CurrencyUnit } from '@divbelt/economy';
import { Card, Empty, rarityColor, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import type { BuildGearView, GearRow, Rates } from '../shared/types';
import { CountText, plural, PLUGIN, Value } from './parts';

const LIST_H = 320;
const ROW = 40;
const SLOT_W = 104;
const COUNT_W = 72;
const EACH_W = 84;
const VALUE_W = 96;

function Row({ row, rates, unit }: { row: GearRow; rates: Rates; unit: CurrencyUnit | 'auto' }) {
  const name = row.name ? `${row.name}, ${row.baseType}` : row.baseType;
  return (
    <Box
      data-testid="inventory-gear-row"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        height: ROW,
        px: 1.5,
        borderRadius: 'var(--ek-r-inner)',
        '&:nth-of-type(odd)': { bgcolor: 'var(--ek-well)' },
      }}
    >
      <Typography variant="caption" color="text.secondary" noWrap sx={{ width: SLOT_W, flexShrink: 0 }}>
        {row.label}
      </Typography>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc variant="body2" color={rarityColor(row.rarity)} sx={{ fontWeight: 700 }}>
          {row.corrupted ? `${name} (corrupted)` : name}
        </Trunc>
      </Box>
      <CountText count={row.count} width={COUNT_W} />
      <Tooltip title={row.note ?? ''} disableHoverListener={!row.note}>
        <Box sx={{ display: 'flex', flexShrink: 0 }}>
          <Value divine={row.unit} rates={rates} unit={unit} width={EACH_W} />
        </Box>
      </Tooltip>
      <Value
        divine={row.unit === null ? null : row.unit * row.count}
        rates={rates}
        unit={unit}
        width={VALUE_W}
      />
    </Box>
  );
}

function Head() {
  const head = (text: string, width: number, align: 'left' | 'right' = 'right') => (
    <Typography
      variant="caption"
      color="text.secondary"
      sx={{ width, flexShrink: 0, textAlign: align }}
      noWrap
    >
      {text}
    </Typography>
  );
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 24, px: 1.5 }}>
      {head('Slot', SLOT_W, 'left')}
      <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }} noWrap>
        Item
      </Typography>
      {head('Count', COUNT_W)}
      {head('Each', EACH_W)}
      {head('Value', VALUE_W)}
    </Box>
  );
}

/** The active build's worn items, jewels and socketed runes, valued with poe.ninja prices. */
export function BuildGearCard({ rates, unit }: { rates: Rates; unit: CurrencyUnit | 'auto' }) {
  const api = usePlugin(PLUGIN);
  const live = usePluginData<BuildGearView>(PLUGIN, 'build-gear', [], ['gear']);
  const v = live.data;
  const b = v?.build ?? null;
  const unpriced = v ? v.rows.length - v.priced : 0;
  return (
    <Card
      title="Build gear"
      count={v?.rows.length ?? 0}
      hint={b ? `${b.title}, from ${b.source}` : 'The gear of the active build'}
      testId="inventory-gear"
      actions={
        <Button
          variant="outlined"
          startIcon={v?.inScan ? <CheckRounded /> : <AddRounded />}
          disabled={!b || !v?.rows.length || v.inScan}
          onClick={() => void api.invoke('add-build-gear')}
          data-testid="inventory-gear-add"
        >
          {v?.inScan ? 'In the scan' : 'Add to scan'}
        </Button>
      }
    >
      {!v || !b ? (
        <Box sx={{ height: 48 + 24 + LIST_H }} data-testid="inventory-gear-empty">
          <Empty fill>
            {!v ? (
              live.error ? (
                `The build gear could not be loaded: ${live.error}`
              ) : (
                'Loading'
              )
            ) : (
              <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                <Typography variant="body2" color="text.secondary">
                  No build is active. Import one to value its worn items, jewels and runes.
                </Typography>
                <Button
                  variant="outlined"
                  onClick={() => void api.invoke('open-build-import')}
                  data-testid="inventory-gear-import"
                >
                  Open Build import
                </Button>
              </Box>
            )}
          </Empty>
        </Box>
      ) : (
        <>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, height: 48 }}>
            <Value
              divine={v.total}
              rates={rates}
              unit={unit}
              width={160}
              size="h2"
              align="left"
              testId="inventory-gear-total"
            />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Trunc variant="caption" color="text.secondary">
                {`${plural(v.priced, 'row')} priced${unpriced ? `, ${unpriced} without a price` : ''}`}
              </Trunc>
              <Trunc variant="caption" color="text.secondary">
                {unpriced ? 'Rare and magic items have no market price. Hover a price for why.' : ' '}
              </Trunc>
            </Box>
          </Box>
          <Head />
          <Box sx={{ height: LIST_H, overflowY: 'auto' }} data-testid="inventory-gear-list">
            {v.rows.length === 0 ? (
              <Empty>This build has no gear.</Empty>
            ) : (
              v.rows.map((r) => <Row key={r.id} row={r} rates={rates} unit={unit} />)
            )}
          </Box>
        </>
      )}
    </Card>
  );
}
