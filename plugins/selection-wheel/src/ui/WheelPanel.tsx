import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { IconAction, usePlugin, usePluginData, useSettings } from '@divbelt/ui';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { activeLayout, displayLabel, displayName, type RunResult, type WheelState } from '../shared/layouts';
import { PLUGIN } from '../shared/manifest';
import { findPanelSpec, keepsKeyboard, useTools } from './common';
import { WheelView } from './WheelView';

const REFUSED: Record<Exclude<RunResult, { ok: true }>['reason'], string> = {
  'no-slice': 'Nothing there',
  'no-panel': 'That tool is off',
  'bad-page': 'That page is gone',
  'bad-url': 'Use an https:// link',
  failed: 'The link did not open',
};

/** The wheel at the cursor: hover fills a slice, a click or keys 1 to 8 run it and close the wheel. */
export function WheelPanel({ close, focusGame, openCount }: PanelProps) {
  const api = usePlugin(PLUGIN);
  const { data: state } = usePluginData<WheelState>(PLUGIN, 'state', [], ['changed']);
  const [settings] = useSettings(PLUGIN);
  const tools = useTools();
  const [refused, setRefused] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const layout = state ? activeLayout(state) : null;

  useEffect(() => {
    root.current?.focus();
  }, [openCount]);

  const run = async (index: number) => {
    const item = layout?.items[index];
    if (!item || busy.current) return;
    busy.current = true;
    try {
      const res = await api.invoke<RunResult>('run', index);
      if (!res.ok) return setRefused(REFUSED[res.reason]);
      // a panel that needs no keyboard hands it back to the game
      if (item.action.kind === 'panel' && !keepsKeyboard(findPanelSpec(tools, item.action.panelId)))
        focusGame();
    } finally {
      busy.current = false;
    }
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || !/^[1-8]$/.test(e.key)) return;
    e.preventDefault();
    void run(Number(e.key) - 1);
  };

  return (
    <Box
      ref={root}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      data-testid="wheel-panel"
      sx={{
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        outline: 'none',
        // the panel has no card, so the wheel casts its own shadow
        '& [data-testid="wheel"]': { filter: 'drop-shadow(0 2px 5px rgba(0,0,0,0.5))' },
      }}
    >
      {layout && (
        <WheelView
          items={layout.items}
          iconsOnly={settings?.iconsOnly === true}
          onPick={(i) => void run(i)}
          hub={(hovered) => (
            <>
              <Typography
                noWrap
                data-testid="wheel-hub-label"
                sx={{
                  width: '100%',
                  height: 20,
                  lineHeight: '20px',
                  fontSize: 13,
                  fontWeight: 800,
                  color: refused && !hovered ? 'var(--ek-crit)' : hovered ? 'text.primary' : 'text.secondary',
                }}
              >
                {hovered ? displayLabel(hovered) : (refused ?? displayName(layout))}
              </Typography>
              <IconAction title="Close" onClick={close} testId="wheel-close">
                <CloseRounded fontSize="small" />
              </IconAction>
            </>
          )}
        />
      )}
    </Box>
  );
}
