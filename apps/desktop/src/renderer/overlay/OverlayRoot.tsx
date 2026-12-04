import { Box, Button, Typography } from '@mui/material';
import { qualify, type PanelSpec } from '@divbelt/core';
import type { PluginInfo } from '@divbelt/plugin-api/ui';
import { invoke, useOverlayState } from '@divbelt/ui';
import { useEffect, useMemo, useState } from 'react';
import { ErrorBoundary } from '../shared/ErrorBoundary';
import { uiPlugin } from '../registry';
import { PanelFrame } from './PanelFrame';

/** The transparent overlay page: every open panel at its place, and the move-mode bar. */
export function OverlayRoot() {
  const state = useOverlayState();
  const [plugins, setPlugins] = useState<PluginInfo[]>([]);
  useEffect(() => {
    void invoke('plugins:list').then(setPlugins);
  }, []);
  const specs = useMemo(() => {
    const m = new Map<string, { pluginId: string; localId: string; spec: PanelSpec }>();
    for (const p of plugins)
      for (const s of p.manifest.panels ?? [])
        m.set(qualify(p.manifest.id, s.id), { pluginId: p.manifest.id, localId: s.id, spec: s });
    return m;
  }, [plugins]);

  if (!state) return null;
  return (
    <Box sx={{ position: 'fixed', inset: 0, pointerEvents: 'none' }} data-testid="overlay-root">
      {state.editing && (
        <Box
          onMouseEnter={() => void invoke('overlay:interactive', '__editbar__')}
          onMouseLeave={() => void invoke('overlay:interactive', null)}
          sx={{
            position: 'absolute',
            top: 16,
            left: '50%',
            transform: 'translateX(-50%)',
            display: 'flex',
            alignItems: 'center',
            gap: 2,
            px: 2,
            py: 1,
            bgcolor: 'var(--ek-overlay-surface)',
            borderRadius: 'var(--ek-r-panel)',
            pointerEvents: 'auto',
          }}
        >
          <Typography variant="body2" sx={{ fontWeight: 700 }}>
            Move mode: drag panels by their header
          </Typography>
          <Button size="small" variant="contained" onClick={() => void invoke('overlay:editing', false)}>
            Done
          </Button>
        </Box>
      )}
      {state.panels
        .filter((p) => p.open)
        .map((p) => {
          const meta = specs.get(p.id);
          if (!meta) return null;
          const Component = uiPlugin(meta.pluginId)?.panels?.[meta.localId];
          if (!Component) return null;
          return (
            <PanelFrame key={p.id} panel={p} spec={meta.spec} editing={state.editing}>
              <ErrorBoundary scope={p.id}>
                <Component
                  pluginId={meta.pluginId}
                  panelId={meta.localId}
                  props={p.props}
                  openCount={p.openCount}
                  close={() => void invoke('overlay:close', p.id)}
                  focusGame={() => void invoke('overlay:focus-game')}
                />
              </ErrorBoundary>
            </PanelFrame>
          );
        })}
    </Box>
  );
}
