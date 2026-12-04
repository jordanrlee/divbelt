import CloseRounded from '@mui/icons-material/CloseRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import { Box, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { IconAction, usePlugin, usePluginData } from '@divbelt/ui';
import { useState } from 'react';
import type { WatchView } from '../shared/types';
import { PLUGIN, useOverview } from './hooks';
import { Freshness, RefreshAction, SNAPSHOT_NOTE, WatchList } from './parts';

/** The overlay panel: the watchlist with the spread now and since each item was added. */
export function FlipPanel({ close }: PanelProps) {
  const api = usePlugin(PLUGIN);
  const ov = useOverview();
  const o = ov.data;
  const watch = usePluginData<WatchView>(PLUGIN, 'watchlist', [], ['prices', 'watch']);
  const [busy, setBusy] = useState(false);

  const refresh = () => {
    setBusy(true);
    void api.invoke('refresh').finally(() => {
      setBusy(false);
      ov.reload();
    });
  };

  return (
    <Box
      data-testid="flip-panel"
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', p: 2, gap: 1.25 }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, minHeight: 44 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h3" noWrap>
            Flipping watchlist
          </Typography>
          {o ? <Freshness overview={o} note={false} /> : <Typography variant="caption"> </Typography>}
        </Box>
        <RefreshAction loading={busy || Boolean(o?.loading)} onRefresh={refresh} />
        <IconAction
          title="Open the flipping page"
          onClick={() => void api.invoke('open-page')}
          testId="flip-open-page"
        >
          <OpenInNewRounded fontSize="small" />
        </IconAction>
        <IconAction title="Close" onClick={close} testId="flip-close">
          <CloseRounded fontSize="small" />
        </IconAction>
      </Box>
      <WatchList view={watch.data} costPct={o?.settings.costPct ?? 1} compact />
      <Typography variant="caption" noWrap sx={{ height: 18, color: 'text.secondary' }}>
        {`${SNAPSHOT_NOTE}.`}
      </Typography>
    </Box>
  );
}
