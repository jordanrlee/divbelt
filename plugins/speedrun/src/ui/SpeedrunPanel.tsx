import CloseRounded from '@mui/icons-material/CloseRounded';
import FlagRounded from '@mui/icons-material/FlagRounded';
import PauseRounded from '@mui/icons-material/PauseRounded';
import PlayArrowRounded from '@mui/icons-material/PlayArrowRounded';
import StopRounded from '@mui/icons-material/StopRounded';
import { Box, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { IconAction, Trunc, usePlugin, usePluginData, useSettings } from '@divbelt/ui';
import { splitDeltas } from '../shared/compare';
import { elapsedAt } from '../shared/timer';
import { DEFAULT_SETTINGS, type LiveState } from '../shared/types';
import { DeltaText, PLUGIN, STATE_LABEL, TimeText, useNow } from './parts';

const HEADER = 32;
const ROW = 24;
const TIME_W = 92;
const DELTA_W = 84;
const TIME_BIG_W = 256;

/** The run over the game: the time, the last splits with their deltas and the current zone; only the buttons take the mouse. */
export function SpeedrunPanel({ close, focusGame }: PanelProps) {
  const api = usePlugin(PLUGIN);
  const { data } = usePluginData<LiveState>(PLUGIN, 'state', [], ['changed', 'history']);
  const [settings] = useSettings(PLUGIN);
  const rows =
    typeof settings?.panelSplits === 'number' ? settings.panelSplits : DEFAULT_SETTINGS.panelSplits;
  const t = data?.timer;
  const state = t?.state ?? 'idle';
  const now = useNow(state === 'running');
  const elapsed = t ? elapsedAt(t, now) : 0;
  const splits = t?.splits ?? [];
  const deltas = splitDeltas(splits, data?.reference ?? null);
  const shown = splits.map((s, i) => ({ s, d: deltas[i] ?? null, n: i + 1 })).slice(-rows);
  const running = state === 'running';
  const active = running || state === 'paused';

  const call = (method: string) => void api.invoke(method).finally(focusGame);

  return (
    <Box
      data-testid="speedrun-panel"
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', px: 1.5 }}
    >
      <Box sx={{ height: HEADER, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }} data-testid="speedrun-zone">
          <Trunc variant="body2" color="text.secondary" sx={{ fontWeight: 700 }}>
            {t?.zone?.name ?? 'No zone yet'}
          </Trunc>
        </Box>
        <Box data-ek-hit data-testid="speedrun-controls" sx={{ display: 'flex', flexShrink: 0 }}>
          <IconAction
            title={running ? 'Pause' : state === 'paused' ? 'Resume' : 'Start'}
            onClick={() => call('start-pause')}
            testId="speedrun-panel-start"
          >
            {running ? <PauseRounded fontSize="small" /> : <PlayArrowRounded fontSize="small" />}
          </IconAction>
          <IconAction
            title="Split"
            onClick={() => call('split')}
            disabled={!running}
            testId="speedrun-panel-split"
          >
            <FlagRounded fontSize="small" />
          </IconAction>
          <IconAction
            title="Stop and save"
            onClick={() => call('stop')}
            disabled={!active}
            testId="speedrun-panel-stop"
          >
            <StopRounded fontSize="small" />
          </IconAction>
          <IconAction title="Close" onClick={close} testId="speedrun-close">
            <CloseRounded fontSize="small" />
          </IconAction>
        </Box>
      </Box>
      <Box sx={{ display: 'flex', justifyContent: 'flex-end', flexShrink: 0 }}>
        <TimeText
          ms={elapsed}
          width={TIME_BIG_W}
          testId="speedrun-time"
          sx={{
            fontSize: 40,
            fontWeight: 800,
            lineHeight: 1.15,
            color: running ? 'text.primary' : 'text.secondary',
          }}
        />
      </Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: ROW, flexShrink: 0 }}>
        <Typography
          variant="caption"
          data-testid="speedrun-state"
          sx={{
            width: 64,
            flexShrink: 0,
            color: running ? 'text.primary' : 'text.secondary',
            fontWeight: 700,
          }}
        >
          {STATE_LABEL[state]}
        </Typography>
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ flex: 1, minWidth: 0, textAlign: 'right' }}
          noWrap
        >
          {data?.reference ? 'Personal best' : 'No personal best yet'}
        </Typography>
        <Typography variant="caption" color="text.secondary" component="span">
          <TimeText
            ms={data?.reference?.totalMs ?? 0}
            width={TIME_W}
            testId="speedrun-pb"
            sx={{ visibility: data?.reference ? 'visible' : 'hidden' }}
          />
        </Typography>
      </Box>
      <Box data-testid="speedrun-splits" sx={{ display: 'flex', flexDirection: 'column', mt: 0.5 }}>
        {Array.from({ length: rows }, (_, i) => {
          const row = shown[i];
          return (
            <Box
              key={row?.n ?? `empty-${i}`}
              data-testid={row ? `speedrun-split-${row.n}` : undefined}
              sx={{
                display: 'flex',
                alignItems: 'center',
                gap: 1,
                height: ROW,
                fontSize: 13,
                visibility: row ? 'visible' : 'hidden',
              }}
            >
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Trunc variant="body2" sx={{ fontSize: 'inherit' }}>
                  {row?.s.name ?? ''}
                </Trunc>
              </Box>
              {data?.reference && <DeltaText ms={row?.d ?? null} width={DELTA_W} />}
              <TimeText ms={row?.s.elapsed ?? 0} width={TIME_W} />
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}
