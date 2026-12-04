import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { IconAction } from '@divbelt/ui';
import { useState } from 'react';
import { type Layer } from '../shared/bindings';
import { DIAGRAM_HEIGHT, DIAGRAM_WIDTH } from '../shared/layout';
import { Diagram, LayerSwitch, Legend, useKeyboardState, useToolNames } from './diagram';

const HEADER = 34;

/** The diagram over the game: keys let clicks through, only the layer switch and close take the mouse. */
export function KeyboardPanel({ close, focusGame }: PanelProps) {
  const state = useKeyboardState();
  const names = useToolNames();
  const [layer, setLayer] = useState<Layer>('');

  return (
    <Box
      data-testid="kb-panel"
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', gap: 1, px: 1.5, pt: 1, pb: 1.5 }}
    >
      <Box sx={{ height: HEADER, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 1.5 }}>
        <Typography variant="body2" noWrap sx={{ fontWeight: 800 }}>
          Keyboard
        </Typography>
        <LayerSwitch
          value={layer}
          hit
          testPrefix="kb-panel-layer"
          onChange={(l) => {
            setLayer(l);
            focusGame();
          }}
        />
        <Box sx={{ flex: 1, minWidth: 0, display: 'flex', justifyContent: 'flex-end', overflow: 'hidden' }}>
          <Legend />
        </Box>
        <Box data-ek-hit sx={{ flexShrink: 0 }}>
          <IconAction title="Close" onClick={close} testId="kb-panel-close">
            <CloseRounded fontSize="small" />
          </IconAction>
        </Box>
      </Box>
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          containerType: 'size',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Diagram
          state={state}
          layer={layer}
          names={names}
          width={`min(100cqw, calc(100cqh * ${DIAGRAM_WIDTH / DIAGRAM_HEIGHT}))`}
          testId="kb-panel-diagram"
        />
      </Box>
    </Box>
  );
}
