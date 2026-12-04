import { Box, type SxProps, type Theme } from '@mui/material';
import { useEffect, useState } from 'react';
import { deltaTone, formatDelta, formatTime } from '../shared/format';
import type { TimerState } from '../shared/types';

export const PLUGIN = 'speedrun';

const TICK_MS = 31;

export const STATE_LABEL: Record<TimerState, string> = {
  idle: 'Ready',
  running: 'Running',
  paused: 'Paused',
  finished: 'Finished',
};

/** The wall clock, ticking while live is true. */
export function useNow(live: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!live) return;
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, [live]);
  return now;
}

const TONE_COLOR = { ahead: 'var(--ek-good)', behind: 'var(--ek-crit)', even: 'text.secondary' } as const;

/** A run time in a fixed-width slot with tabular digits. */
export function TimeText({
  ms,
  width,
  sx,
  testId,
}: {
  ms: number;
  width: number;
  sx?: SxProps<Theme>;
  testId?: string;
}) {
  return (
    <Box
      component="span"
      data-testid={testId}
      sx={{
        display: 'inline-block',
        width,
        flexShrink: 0,
        textAlign: 'right',
        whiteSpace: 'nowrap',
        fontVariantNumeric: 'tabular-nums',
        ...sx,
      }}
    >
      {formatTime(ms)}
    </Box>
  );
}

/** A difference against the personal best: ahead in good text, behind in crit text; empty keeps its slot. */
export function DeltaText({ ms, width, testId }: { ms: number | null; width: number; testId?: string }) {
  return (
    <Box
      component="span"
      data-testid={testId}
      sx={{
        display: 'inline-block',
        width,
        flexShrink: 0,
        textAlign: 'right',
        whiteSpace: 'nowrap',
        fontVariantNumeric: 'tabular-nums',
        fontWeight: 700,
        color: ms === null ? 'text.secondary' : TONE_COLOR[deltaTone(ms)],
        visibility: ms === null ? 'hidden' : 'visible',
      }}
    >
      {ms === null ? '+0:00.00' : formatDelta(ms)}
    </Box>
  );
}
