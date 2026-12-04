import CloseRounded from '@mui/icons-material/CloseRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import { Box, Button, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { IconAction, Select, Trunc } from '@divbelt/ui';
import type { ReactNode } from 'react';
import { activeText, ascendancyOptions, CLASS_OPTIONS, leagueOptions, Note, useHeatmap } from './parts';

/** The small picker over the game; it closes once a heatmap opens. */
export function HeatmapPanel({ close }: PanelProps) {
  const h = useHeatmap();
  const active = h.state?.active ?? null;
  const open = async (method: 'open' | 'open-active') => {
    if (await h.run(method)) close();
  };
  return (
    <Box
      data-testid="hm-panel"
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', p: 2, gap: 1 }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minHeight: 44 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h3" noWrap>
            Heatmap
          </Typography>
          <Trunc variant="caption" color="text.secondary">
            Opens the poe.ninja heatmap in your browser
          </Trunc>
        </Box>
        <IconAction title="Close" onClick={close} testId="hm-close">
          <CloseRounded fontSize="small" />
        </IconAction>
      </Box>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: '96px 1fr',
          alignItems: 'center',
          rowGap: 1,
          columnGap: 1.5,
        }}
      >
        <FieldLabel>Class</FieldLabel>
        <Select
          value={h.picks.className}
          options={CLASS_OPTIONS}
          onChange={(v) => h.set({ className: v })}
          width="100%"
          testId="hm-class"
        />
        <FieldLabel>Ascendancy</FieldLabel>
        <Select
          value={h.picks.ascendancy}
          options={ascendancyOptions(h.picks.className)}
          onChange={(v) => h.set({ ascendancy: v })}
          width="100%"
          testId="hm-ascendancy"
        />
        <FieldLabel>League</FieldLabel>
        <Select
          value={h.picks.league}
          options={leagueOptions(h.state)}
          onChange={(v) => h.set({ league: v })}
          width="100%"
          testId="hm-league"
        />
      </Box>
      <Button
        variant="contained"
        startIcon={<OpenInNewRounded />}
        onClick={() => void open('open')}
        data-testid="hm-open"
        sx={{ mt: 1 }}
      >
        Open heatmap
      </Button>
      <Button
        variant="outlined"
        startIcon={<OpenInNewRounded />}
        onClick={() => void open('open-active')}
        disabled={!active}
        data-testid="hm-open-active"
        sx={{ minWidth: 0 }}
      >
        <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {active ? `Active build: ${activeText(active)}` : 'No active build'}
        </Box>
      </Button>
      <Note text={h.error} testId="hm-error" />
    </Box>
  );
}

function FieldLabel({ children }: { children: ReactNode }) {
  return (
    <Typography variant="caption" color="text.secondary" noWrap sx={{ fontWeight: 700 }}>
      {children}
    </Typography>
  );
}
