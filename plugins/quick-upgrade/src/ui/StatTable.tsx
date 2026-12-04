import { Box, Typography } from '@mui/material';
import { Trunc } from '@divbelt/ui';
import { num } from '../shared/format';
import type { QueryStat } from '../shared/types';

const COL = { width: 64, textAlign: 'right', fontVariantNumeric: 'tabular-nums', flexShrink: 0 } as const;

/** The weighted stats of a search: label, weight and the hovered item's value, in aligned columns. */
export function StatTable({ stats, testId }: { stats: readonly QueryStat[]; testId?: string }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: 0, flex: 1 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 24, px: 1.5 }}>
        <Typography variant="caption" sx={{ flex: 1, color: 'text.secondary', fontWeight: 700 }}>
          Stat
        </Typography>
        <Typography variant="caption" sx={{ ...COL, color: 'text.secondary', fontWeight: 700 }}>
          Weight
        </Typography>
        <Typography variant="caption" sx={{ ...COL, color: 'text.secondary', fontWeight: 700 }}>
          Yours
        </Typography>
      </Box>
      <Box
        data-testid={testId}
        sx={{
          flex: 1,
          minHeight: 0,
          overflowY: 'auto',
          bgcolor: 'var(--ek-well)',
          borderRadius: 'var(--ek-r-inner)',
          py: 0.5,
        }}
      >
        {stats.map((s) => (
          <Box key={s.ids[0]} sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 30, px: 1.5 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Trunc variant="body2">{s.label}</Trunc>
            </Box>
            <Typography variant="body2" sx={COL}>
              {num(s.weight)}
            </Typography>
            <Typography
              variant="body2"
              sx={{ ...COL, color: s.value === null ? 'text.secondary' : 'text.primary' }}
            >
              {s.value === null ? '-' : num(s.value, 1)}
            </Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
