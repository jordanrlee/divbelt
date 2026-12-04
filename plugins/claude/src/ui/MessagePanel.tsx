import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { IconAction, RADIUS, usePluginData } from '@divbelt/ui';
import { CLAUDE_ID, type ClaudeMessage, type MessageTone } from '../shared/manifest';

const TONE: Record<MessageTone, string> = {
  info: 'var(--ek-bone)',
  good: 'var(--ek-good)',
  warn: 'var(--ek-warn)',
  crit: 'var(--ek-crit)',
};

/** Claude's latest message over the game; only the close button takes the mouse. */
export function MessagePanel({ close }: PanelProps) {
  const { data } = usePluginData<ClaudeMessage | null>(CLAUDE_ID, 'message', [], ['message']);
  const tone = TONE[data?.tone ?? 'info'];
  return (
    <Box
      data-testid="claude-panel"
      sx={{
        // the overlay's own card, drawn here so it fits the message; the margin keeps its shadow visible
        mx: 4,
        mt: 2.5,
        mb: 5,
        px: 1.5,
        pb: 1.25,
        maxHeight: 'calc(100% - 60px)',
        display: 'flex',
        flexDirection: 'column',
        bgcolor: 'var(--ek-overlay-surface)',
        border: 1,
        borderColor: 'var(--ek-line)',
        borderRadius: `${RADIUS.panel}px`,
        overflow: 'hidden',
        boxShadow: '0 12px 32px rgba(0,0,0,0.45)',
      }}
    >
      <Box sx={{ height: 32, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 1 }}>
        <AutoAwesomeRounded sx={{ fontSize: 16, color: tone }} />
        <Typography variant="body2" color="text.secondary" sx={{ flex: 1, fontWeight: 700 }} noWrap>
          Claude
        </Typography>
        <Box data-ek-hit sx={{ display: 'flex', flexShrink: 0 }}>
          <IconAction title="Close" onClick={close} testId="claude-panel-close">
            <CloseRounded fontSize="small" />
          </IconAction>
        </Box>
      </Box>
      {data?.asked && (
        <Typography
          variant="caption"
          color="text.secondary"
          data-testid="claude-panel-asked"
          sx={{
            flexShrink: 0,
            mb: 0.5,
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
            overflowWrap: 'anywhere',
          }}
        >
          {`You: ${data.asked}`}
        </Typography>
      )}
      <Typography
        variant="body2"
        data-testid="claude-panel-text"
        sx={{
          minHeight: 0,
          overflow: 'hidden',
          whiteSpace: 'pre-wrap',
          overflowWrap: 'anywhere',
          fontStyle: data?.pending ? 'italic' : undefined,
          color: data?.tone === 'info' || !data ? (data?.pending ? 'text.secondary' : 'text.primary') : tone,
        }}
      >
        {data?.text ?? ''}
      </Typography>
    </Box>
  );
}
