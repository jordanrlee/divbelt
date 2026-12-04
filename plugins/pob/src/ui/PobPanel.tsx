import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { IconAction, Trunc, usePluginData } from '@divbelt/ui';
import { classLine, formatNumber, formatStat, RESISTS, resistTone, type StatFormat } from '../shared/stats';
import type { ActiveView } from '../shared/types';
import { PLUGIN } from './parts';

const HEADER = 32;
const ROW = 26;
const TONE = { good: 'var(--ek-good)', warn: 'var(--ek-warn)', crit: 'var(--ek-crit)' } as const;

const ROWS: ReadonlyArray<{ key: string; label: string; format: StatFormat }> = [
  { key: 'Life', label: 'Life', format: 'int' },
  { key: 'EnergyShield', label: 'Energy shield', format: 'int' },
  { key: 'Mana', label: 'Mana', format: 'int' },
  { key: 'Spirit', label: 'Spirit', format: 'int' },
  { key: 'Evasion', label: 'Evasion', format: 'int' },
  { key: 'Armour', label: 'Armour', format: 'int' },
  { key: 'TotalDPS', label: 'Total DPS', format: 'dps' },
];

/** The active build's key stats over the game; only the close button takes the mouse. */
export function PobPanel({ close }: PanelProps) {
  const { data } = usePluginData<ActiveView | null>(PLUGIN, 'active', [], ['active', 'builds']);
  const stats = data?.build.stats ?? {};
  return (
    <Box data-testid="pob-panel" sx={{ display: 'flex', flexDirection: 'column', height: '100%', px: 1.5 }}>
      <Box sx={{ height: HEADER, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 1 }}>
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1, fontWeight: 700 }} noWrap>
          Active build
        </Typography>
        <Box data-ek-hit sx={{ display: 'flex', flexShrink: 0 }}>
          <IconAction title="Close" onClick={close} testId="pob-close">
            <CloseRounded fontSize="small" />
          </IconAction>
        </Box>
      </Box>
      {!data ? (
        <Typography
          variant="body2"
          color="text.secondary"
          sx={{ lineHeight: `${ROW}px` }}
          data-testid="pob-panel-empty"
        >
          No active build. Import one on the Path of Building page.
        </Typography>
      ) : (
        <>
          <Box sx={{ height: 44, flexShrink: 0 }}>
            <Trunc variant="h3">{data.name}</Trunc>
            <Trunc variant="caption" color="text.secondary">
              {classLine(data.build)}
            </Trunc>
          </Box>
          <Box sx={{ mt: 1 }} data-testid="pob-panel-stats">
            {ROWS.map((r) => (
              <Box key={r.key} sx={{ display: 'flex', alignItems: 'center', height: ROW }}>
                <Typography variant="body2" color="text.secondary" noWrap sx={{ flex: 1 }}>
                  {r.label}
                </Typography>
                <Typography
                  variant="body2"
                  noWrap
                  data-testid={`pob-panel-${r.key}`}
                  sx={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatStat(stats[r.key], r.format)}
                </Typography>
              </Box>
            ))}
          </Box>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 0.5, mt: 1 }}>
            {RESISTS.map((r) => {
              const v = stats[r.key];
              return (
                <Box
                  key={r.key}
                  sx={{
                    textAlign: 'center',
                    bgcolor: 'var(--ek-well)',
                    borderRadius: 'var(--ek-r-inner)',
                    py: 0.5,
                  }}
                >
                  <Typography variant="caption" color="text.secondary" noWrap component="div">
                    {r.label}
                  </Typography>
                  <Typography
                    variant="body2"
                    noWrap
                    data-testid={`pob-panel-${r.key}`}
                    sx={{
                      fontWeight: 800,
                      fontVariantNumeric: 'tabular-nums',
                      color: v === undefined ? 'text.secondary' : TONE[resistTone(v, stats[r.over])],
                    }}
                  >
                    {v === undefined ? '-' : `${formatNumber(v, 0)}%`}
                  </Typography>
                </Box>
              );
            })}
          </Box>
        </>
      )}
    </Box>
  );
}
