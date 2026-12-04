import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Button, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { Chip, IconAction, TextInput, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import { useRef, useState, type KeyboardEvent } from 'react';
import { CLAUDE_ID, IDLE_HINT, QUESTION_MAX, type AskState } from '../shared/manifest';

const STATUS: Record<AskState['status'], { tone: 'good' | 'warn'; label: string; hint: string }> = {
  listening: { tone: 'good', label: 'Listening', hint: 'Enter sends. Esc closes.' },
  ready: { tone: 'good', label: 'Ready', hint: 'Enter sends. Esc closes.' },
  idle: { tone: 'warn', label: 'No Claude', hint: IDLE_HINT },
  off: {
    tone: 'warn',
    label: 'Access off',
    hint: 'Turn on Claude access with Read and change on the Claude page.',
  },
};

/** A question box over the game; Enter sends it to Claude and gives the keyboard back to the game. */
export function AskPanel({ close, focusGame }: PanelProps) {
  const plugin = usePlugin(CLAUDE_ID);
  const { data } = usePluginData<AskState>(CLAUDE_ID, 'ask-state', [], ['ask']);
  const [text, setText] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const status = STATUS[data?.status ?? 'idle'];
  // only a run continues a conversation; a listening session keeps its own
  const continues = data?.status === 'ready' ? data.conversation : null;
  const newConversation = () => {
    // the plugin's ask event reloads the state
    void plugin.invoke('new-conversation');
    box.current?.querySelector('input')?.focus();
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (!continues || !e.ctrlKey || e.key.toLowerCase() !== 'n') return;
    e.preventDefault();
    newConversation();
  };
  const send = () => {
    if (!text.trim()) return;
    void plugin.invoke('ask', text).then(() => {
      close();
      focusGame();
    });
  };
  return (
    <Box
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', p: 1.5, gap: 1 }}
      data-testid="claude-ask"
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 36, pl: 0.5 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Trunc variant="h3">Ask Claude</Trunc>
        </Box>
        <Chip tone={status.tone}>
          <span data-testid="claude-ask-status">{status.label}</span>
        </Chip>
        <IconAction title="Close" onClick={close} testId="claude-ask-close">
          <CloseRounded fontSize="small" />
        </IconAction>
      </Box>
      <Box sx={{ px: 0.5 }} ref={box} onKeyDown={onKeyDown}>
        <TextInput
          autoFocus
          value={text}
          onChange={setText}
          onEnter={send}
          placeholder="Speak with your dictation key, or type"
          width="100%"
          maxLength={QUESTION_MAX}
          testId="claude-ask-input"
        />
      </Box>
      {continues ? (
        // the hint row says which question a follow-up continues, so the box keeps its height
        <Box
          sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 0.5 }}
          data-testid="claude-ask-conversation"
        >
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Trunc variant="caption" color="text.secondary">{`Continues: ${continues.asked}`}</Trunc>
          </Box>
          <Button
            size="small"
            onClick={newConversation}
            data-testid="claude-ask-new"
            // as tall as the caption beside it, with its text on the input's right edge
            sx={{
              minHeight: 0,
              minWidth: 0,
              py: 0,
              px: 0.75,
              mr: -0.75,
              typography: 'caption',
              fontWeight: 600,
              lineHeight: 1.66,
            }}
          >
            New conversation (Ctrl+N)
          </Button>
        </Box>
      ) : (
        <Typography
          variant="caption"
          color="text.secondary"
          noWrap
          sx={{ px: 0.5 }}
          data-testid="claude-ask-hint"
        >
          {status.hint}
        </Typography>
      )}
    </Box>
  );
}
