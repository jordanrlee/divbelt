import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { IconAction, Sparkline, Trunc, usePluginData, useSettings } from '@divbelt/ui';
import { pricesText } from '../shared/format';
import { rowValue } from '../shared/scan';
import { DEFAULT_SETTINGS, type ScanView, type SnapshotSummary } from '../shared/types';
import { CountText, ItemLine, plural, PLUGIN, useNow, Value } from './parts';

const HEADER = 32;
const ROW = 26;
const COUNT_W = 56;
const VALUE_W = 76;
const TREND_POINTS = 12;

/** The running total over the game and the last items added; only the close button takes the mouse. */
export function InventoryPanel({ close }: PanelProps) {
  const { data } = usePluginData<ScanView>(PLUGIN, 'state', [], ['scan']);
  const snaps = usePluginData<SnapshotSummary[]>(PLUGIN, 'snapshots', [], ['snapshots']);
  const [settings] = useSettings(PLUGIN);
  const rows = typeof settings?.panelItems === 'number' ? settings.panelItems : DEFAULT_SETTINGS.panelItems;
  const items = data?.items.slice(0, rows) ?? [];
  const rates = data?.rates ?? { exalted: 0, chaos: 0 };
  const unit = data?.unit ?? 'auto';
  const history = (snaps.data ?? [])
    .filter((x) => x.league === data?.league)
    .slice(0, TREND_POINTS)
    .reverse();
  const trend = history.map((x) => x.total - history[0]!.total);
  const now = useNow(10_000);
  const status = data?.last && now - data.last.at < 60_000 ? data.last : null;

  return (
    <Box
      data-testid="inventory-panel"
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', px: 1.5 }}
    >
      <Box sx={{ height: HEADER, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 1 }}>
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1, fontWeight: 700 }} noWrap>
          Inventory value
        </Typography>
        <Box data-ek-hit sx={{ display: 'flex', flexShrink: 0 }}>
          <IconAction title="Close" onClick={close} testId="inventory-close">
            <CloseRounded fontSize="small" />
          </IconAction>
        </Box>
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: 44, flexShrink: 0 }}>
        <Value
          divine={data?.total ?? 0}
          rates={rates}
          unit={unit}
          width={150}
          size="h2"
          align="left"
          testId="inventory-total"
        />
        <Box sx={{ flex: 1 }} />
        <Sparkline values={trend} width={88} height={28} />
      </Box>
      <Typography
        variant="caption"
        color="text.secondary"
        data-testid="inventory-summary"
        sx={{ height: 20, flexShrink: 0 }}
        noWrap
      >
        {data ? plural(data.count, 'item') + (data.unpriced ? `, ${data.unpriced} without a price` : '') : ''}
      </Typography>
      <Box data-testid="inventory-recent" sx={{ flex: 1, minHeight: 0, overflow: 'hidden', mt: 0.75 }}>
        {data && data.items.length === 0 && (
          <Typography variant="body2" color="text.secondary" sx={{ lineHeight: `${ROW}px` }} noWrap>
            Hover an item and press the add hotkey.
          </Typography>
        )}
        {items.map((it) => (
          <Box
            key={it.id}
            data-testid={`inventory-recent-${it.id}`}
            sx={{ display: 'flex', alignItems: 'center', gap: 1, height: ROW }}
          >
            <ItemLine item={it} />
            <CountText count={it.count} width={COUNT_W} />
            <Value
              divine={it.unit === null ? null : rowValue(it)}
              rates={rates}
              unit={unit}
              width={VALUE_W}
            />
          </Box>
        ))}
      </Box>
      <Box
        sx={{ height: 28, flexShrink: 0, display: 'flex', alignItems: 'center' }}
        data-testid="inventory-status"
      >
        <Trunc variant="caption" color={status && !status.ok ? 'var(--ek-crit)' : 'text.secondary'}>
          {status ? status.message : data ? pricesText(data.league, data.prices, now) : ''}
        </Trunc>
      </Box>
    </Box>
  );
}
