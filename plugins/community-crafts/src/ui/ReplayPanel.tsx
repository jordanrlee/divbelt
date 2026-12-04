import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Button, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { IconAction, Trunc, usePlugin, usePluginData, usePluginEvent, useSettings } from '@divbelt/ui';
import { useState } from 'react';
import { progressText } from '../shared/replay';
import type { ReplayView } from '../shared/types';
import { PLUGIN } from './parts';

const HEADER = 32;

/** The current craft step over the game; text lets clicks through, only the frame and buttons take the mouse. */
export function ReplayPanel({ close, focusGame }: PanelProps) {
  const api = usePlugin(PLUGIN);
  const { data } = usePluginData<ReplayView | null>(PLUGIN, 'replay');
  const [live, setLive] = useState<{ view: ReplayView | null } | null>(null);
  usePluginEvent<ReplayView | null>(PLUGIN, 'replay', (view) => setLive({ view }));
  const [settings] = useSettings(PLUGIN);
  const size = typeof settings?.textSize === 'number' ? settings.textSize : 18;
  const view = live ? live.view : data;

  const act = (method: string, ...args: unknown[]) => void api.invoke(method, ...args).finally(focusGame);
  const step = view ? view.steps[view.step] : undefined;
  const next = view ? view.steps[view.step + 1] : undefined;
  const last = view ? view.step >= view.steps.length - 1 : true;

  return (
    <Box data-testid="cc-replay-panel" sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Box
        data-ek-hit
        data-testid="cc-replay-frame"
        sx={{
          height: HEADER,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          pl: 1.5,
          pr: 0.5,
          bgcolor: 'var(--ek-well)',
        }}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Trunc variant="body2" sx={{ fontWeight: 800 }}>
            {view?.title ?? 'Craft replay'}
          </Trunc>
        </Box>
        <Typography
          variant="caption"
          data-testid="cc-replay-progress"
          sx={{
            width: 64,
            flexShrink: 0,
            textAlign: 'right',
            fontVariantNumeric: 'tabular-nums',
            visibility: view ? 'visible' : 'hidden',
          }}
        >
          {view ? progressText(view.step, view.steps.length) : ''}
        </Typography>
        <IconAction title="Close" onClick={close} testId="cc-replay-close">
          <CloseRounded fontSize="small" />
        </IconAction>
      </Box>
      <Box
        sx={{ flex: 1, minHeight: 0, px: 1.5, pt: 1.25, display: 'flex', flexDirection: 'column', gap: 0.75 }}
      >
        {!step ? (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            No replay is running. Start one from the Community crafts page.
          </Typography>
        ) : (
          <>
            <Trunc
              lines={3}
              sx={{ fontSize: size, lineHeight: 1.3, fontWeight: 800, height: `${3 * 1.3}em`, flexShrink: 0 }}
            >
              {step.action}
            </Trunc>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 22, flexShrink: 0 }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Trunc sx={{ color: 'var(--ek-item-currency)', fontWeight: 700 }}>
                  {step.currency ?? ''}
                </Trunc>
              </Box>
              <Typography
                variant="body2"
                data-testid="cc-replay-chance"
                sx={{
                  flexShrink: 0,
                  fontWeight: 700,
                  fontVariantNumeric: 'tabular-nums',
                  visibility: step.chance === null ? 'hidden' : 'visible',
                }}
              >
                {`${step.chance ?? 0}% chance`}
              </Typography>
            </Box>
            <Box sx={{ height: 40, flexShrink: 0 }}>
              <Trunc lines={2}>{`Result: ${step.result}`}</Trunc>
            </Box>
            <Box sx={{ height: 36, flexShrink: 0 }}>
              <Trunc lines={2} variant="caption" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                {step.note ?? ''}
              </Trunc>
            </Box>
            <Box sx={{ height: 20, flexShrink: 0 }} data-testid="cc-replay-next-step">
              <Trunc variant="caption" color="var(--ek-ash-dim)">
                {next ? `Next: ${next.action}` : 'This is the last step.'}
              </Trunc>
            </Box>
          </>
        )}
      </Box>
      <Box
        sx={{ display: 'flex', gap: 1, px: 1.5, pb: 1.5, pt: 1, flexShrink: 0, justifyContent: 'flex-end' }}
      >
        <Button
          data-ek-hit
          variant="outlined"
          size="small"
          sx={{ width: 76, visibility: view ? 'visible' : 'hidden' }}
          disabled={!view || view.step === 0}
          onClick={() => act('step', -1)}
          data-testid="cc-replay-back"
        >
          Back
        </Button>
        <Button
          data-ek-hit
          variant="contained"
          size="small"
          sx={{ width: 76, visibility: view ? 'visible' : 'hidden' }}
          disabled={!view || last}
          onClick={() => act('step', 1)}
          data-testid="cc-replay-next"
        >
          Next
        </Button>
        <Button
          data-ek-hit
          variant="outlined"
          size="small"
          sx={{ width: 76, visibility: view ? 'visible' : 'hidden' }}
          onClick={() => act('done')}
          data-testid="cc-replay-done"
        >
          Done
        </Button>
      </Box>
    </Box>
  );
}
