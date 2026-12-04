import { Box, Checkbox, InputBase, Tooltip } from '@mui/material';
import type { SearchSpec, StatFilter } from '@divbelt/trade';
import { Trunc } from '@divbelt/ui';

/** Stat filters of a search: each one on or off, with an editable minimum. */
export function StatRows({
  spec,
  onChange,
  height = 200,
  disabled,
}: {
  spec: SearchSpec;
  onChange: (spec: SearchSpec) => void;
  height?: number;
  disabled?: boolean;
}) {
  const set = (i: number, patch: Partial<StatFilter>) =>
    onChange({ ...spec, stats: spec.stats.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  return (
    <Box
      sx={{
        height,
        overflowY: 'auto',
        bgcolor: 'var(--ek-well)',
        borderRadius: 'var(--ek-r-inner)',
        py: 0.5,
      }}
      data-testid="tl-stats"
    >
      {spec.stats.length === 0 && (
        <Box sx={{ px: 1.5, py: 1, color: 'text.secondary', fontSize: 13 }}>
          This item has no stats to search. The link searches for the base type.
        </Box>
      )}
      {spec.stats.map((f, i) => (
        <Box key={f.id} sx={{ display: 'flex', alignItems: 'center', gap: 0.5, height: 32, pr: 1 }}>
          <Checkbox
            size="small"
            checked={f.enabled}
            disabled={disabled}
            onChange={(_e, v) => set(i, { enabled: v })}
            slotProps={{ input: { 'aria-label': f.text } as Record<string, string> }}
          />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Trunc variant="body2" color={f.enabled ? undefined : 'text.secondary'}>
              {f.text}
            </Trunc>
          </Box>
          <Tooltip title="Minimum">
            <InputBase
              value={f.min ?? ''}
              disabled={disabled}
              onChange={(e) => {
                const n = e.target.value === '' ? null : Number(e.target.value);
                if (n === null || Number.isFinite(n)) set(i, { min: n });
              }}
              inputProps={{ inputMode: 'decimal', 'aria-label': `Minimum for ${f.text}` }}
              sx={{
                width: 60,
                height: 26,
                px: 1,
                fontSize: 13,
                bgcolor: 'var(--ek-control)',
                borderRadius: 'var(--ek-r-inner)',
                '& input': { textAlign: 'right', p: 0 },
              }}
            />
          </Tooltip>
        </Box>
      ))}
    </Box>
  );
}
