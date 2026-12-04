import CloseRounded from '@mui/icons-material/CloseRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { Box, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { IconAction, invoke, Trunc, usePlugin } from '@divbelt/ui';
import { useEffect } from 'react';
import { PLUGIN } from '../shared/types';
import { ResultList, ScanProgress, statusText, useScanView } from './parts';

/** The rewards of the last scan beside the grid; closing it also clears the highlights. */
export function ResultsPanel({ close, focusGame }: PanelProps) {
  const api = usePlugin(PLUGIN);
  const { data: view } = useScanView();
  const working = view?.state === 'working';

  // the host unmounts the panel when it closes, by Escape, a click outside or the X
  useEffect(
    () => () => {
      void invoke('plugin:invoke', PLUGIN, 'dismiss', []);
    },
    [],
  );

  const rescan = () => {
    void api.invoke('scan').finally(focusGame);
  };

  return (
    <Box
      data-testid="ritual-panel"
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', p: 2, gap: 1.25 }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, minHeight: 44 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h3" noWrap>
            Ritual rewards
          </Typography>
          <Trunc variant="caption" color={view?.state === 'error' ? 'var(--ek-crit)' : 'text.secondary'}>
            {statusText(view)}
          </Trunc>
        </Box>
        <IconAction title="Scan again" onClick={rescan} disabled={working} testId="ritual-rescan">
          <RefreshRounded fontSize="small" />
        </IconAction>
        <IconAction title="Close" onClick={close} testId="ritual-close">
          <CloseRounded fontSize="small" />
        </IconAction>
      </Box>
      <ScanProgress view={view} />
      <ResultList view={view} />
    </Box>
  );
}
