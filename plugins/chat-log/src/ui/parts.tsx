import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import GroupAddRounded from '@mui/icons-material/GroupAddRounded';
import PersonRemoveRounded from '@mui/icons-material/PersonRemoveRounded';
import BadgeRounded from '@mui/icons-material/BadgeRounded';
import ReplyRounded from '@mui/icons-material/ReplyRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import SwapHorizRounded from '@mui/icons-material/SwapHorizRounded';
import { Box, ButtonBase, InputAdornment, TextField, Tooltip, Typography } from '@mui/material';
import { IconAction, invoke, Trunc, usePlugin, type Option } from '@divbelt/ui';
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { command, COMMAND_LABEL, formatTime, replyTo, type Command } from '../shared/compose';
import { PLUGIN } from '../shared/manifest';
import type { Channel, ChatMessage, Conversation, CopyResult } from '../shared/types';

export const CHANNEL_OPTIONS: Option[] = [
  { value: 'all', label: 'All channels' },
  { value: 'whisper', label: 'Whispers' },
  { value: 'party', label: 'Party' },
  { value: 'guild', label: 'Guild' },
  { value: 'local', label: 'Local' },
  { value: 'global', label: 'Global' },
  { value: 'trade', label: 'Trade' },
];

/** Marks a conversation read; a plain function, so effects can call it. */
export const markRead = (key: string) => invoke('plugin:invoke', PLUGIN, 'mark-read', [key]);

/** True while the window shows; a hidden window marks nothing read. */
export function useVisible(): boolean {
  return useSyncExternalStore(
    (cb) => {
      document.addEventListener('visibilitychange', cb);
      return () => document.removeEventListener('visibilitychange', cb);
    },
    () => document.visibilityState !== 'hidden',
  );
}

/** Copies text through the main side; `note` also shows the note over the game. */
export function useCopy(note: boolean): {
  copy: (text: string) => Promise<CopyResult>;
  last: CopyResult | null;
} {
  const api = usePlugin(PLUGIN);
  const [last, setLast] = useState<CopyResult | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const copy = async (text: string) => {
    const out = await api.invoke<CopyResult>('copy', text, note);
    setLast(out);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setLast(null), 2500);
    return out;
  };
  return { copy, last };
}

/** A search box with a search icon; Escape clears it. */
export function SearchField({
  value,
  onChange,
  placeholder,
  testId,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  testId: string;
}) {
  return (
    <TextField
      size="small"
      fullWidth
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => e.key === 'Escape' && value && (e.stopPropagation(), onChange(''))}
      slotProps={{
        htmlInput: { 'data-testid': testId, spellCheck: false, 'aria-label': placeholder, maxLength: 100 },
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchRounded fontSize="small" sx={{ color: 'text.secondary' }} />
            </InputAdornment>
          ),
        },
      }}
    />
  );
}

/** The unread count in a fixed slot; hidden when everything is read. */
export function UnreadBadge({ count, testId }: { count: number; testId?: string }) {
  return (
    <Box
      component="span"
      data-testid={testId}
      sx={{
        width: 28,
        height: 20,
        flexShrink: 0,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 800,
        fontVariantNumeric: 'tabular-nums',
        color: 'var(--ek-bone)',
        bgcolor: 'var(--ek-blood)',
        visibility: count > 0 ? 'visible' : 'hidden',
      }}
    >
      {count > 99 ? '99+' : count}
    </Box>
  );
}

const CHANNEL_LETTER: Record<Channel, string> = {
  whisper: '@',
  party: '%',
  guild: '&',
  local: 'L',
  global: '#',
  trade: '$',
};

/** A conversation in a list: title, last line, time and unread count. */
export function ConversationRow({
  convo,
  selected,
  onPick,
  height = 56,
}: {
  convo: Conversation;
  selected: boolean;
  onPick: () => void;
  height?: number;
}) {
  const unread = convo.unread > 0;
  const who = convo.last.direction === 'out' ? 'You' : convo.last.name;
  const preview =
    convo.channel === 'whisper' && convo.last.direction === 'in'
      ? convo.last.text
      : `${who}: ${convo.last.text}`;
  return (
    <ButtonBase
      onClick={onPick}
      data-testid={`chat-convo-${convo.key}`}
      aria-label={convo.title}
      sx={{
        width: '100%',
        height,
        px: 1.25,
        gap: 1.25,
        justifyContent: 'flex-start',
        textAlign: 'left',
        borderRadius: 'var(--ek-r-inner)',
        bgcolor: selected ? 'var(--ek-obs3)' : 'transparent',
        '&:hover, &.Mui-focusVisible': { bgcolor: selected ? 'var(--ek-obs3)' : 'var(--ek-well)' },
      }}
    >
      <Tooltip
        title={
          convo.channel === 'whisper'
            ? 'Whisper'
            : CHANNEL_OPTIONS.find((o) => o.value === convo.channel)?.label
        }
      >
        <Box
          component="span"
          sx={{
            width: 28,
            height: 28,
            flexShrink: 0,
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            borderRadius: 999,
            bgcolor: 'var(--ek-obs3)',
            color: 'text.secondary',
            fontSize: 13,
            fontWeight: 800,
          }}
        >
          {CHANNEL_LETTER[convo.channel]}
        </Box>
      </Tooltip>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Trunc
              variant="body2"
              color={unread || selected ? 'text.primary' : 'text.secondary'}
              sx={{ fontWeight: unread ? 800 : 600 }}
            >
              {convo.title}
            </Trunc>
          </Box>
          <Typography
            variant="caption"
            sx={{ flexShrink: 0, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}
          >
            {formatTime(convo.last.at)}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Trunc variant="caption" color={unread ? 'text.primary' : 'text.secondary'}>
              {preview}
            </Trunc>
          </Box>
          <UnreadBadge count={convo.unread} testId={`chat-unread-${convo.key}`} />
        </Box>
      </Box>
    </ButtonBase>
  );
}

const ACTIONS: Array<{ cmd: Command; icon: ReactNode }> = [
  { cmd: 'invite', icon: <GroupAddRounded fontSize="small" /> },
  { cmd: 'kick', icon: <PersonRemoveRounded fontSize="small" /> },
  { cmd: 'tradewith', icon: <SwapHorizRounded fontSize="small" /> },
];

/** Copy-name and party commands for one player; each puts one line of text on the clipboard. */
export function PlayerActions({
  name,
  onCopy,
  testId,
}: {
  name: string;
  onCopy: (text: string) => void;
  testId: string;
}) {
  return (
    <>
      <IconAction title={`Copy the name ${name}`} onClick={() => onCopy(name)} testId={`${testId}-name`}>
        <BadgeRounded fontSize="small" />
      </IconAction>
      {ACTIONS.map((a) => (
        <IconAction
          key={a.cmd}
          title={`${COMMAND_LABEL[a.cmd]}: copy ${command(a.cmd, name)}`}
          onClick={() => onCopy(command(a.cmd, name))}
          testId={`${testId}-${a.cmd}`}
        >
          {a.icon}
        </IconAction>
      ))}
    </>
  );
}

/** One chat line: sender and time, actions on hover, then the text. */
export function MessageRow({
  m,
  draft,
  onCopy,
  lines = 4,
}: {
  m: ChatMessage;
  /** Text the reply carries, such as a typed draft. */
  draft: string;
  onCopy: (text: string) => void;
  lines?: number;
}) {
  const who = m.direction === 'out' ? 'You' : m.name;
  // a whisper's partner is the other player even on a line the player sent
  const player = m.channel === 'whisper' || m.direction === 'in' ? m.name : null;
  const tid = `chat-msg-${m.id}`;
  return (
    <Box
      data-testid={tid}
      data-chat-line
      sx={{
        px: 1.25,
        py: 0.75,
        borderRadius: 'var(--ek-r-inner)',
        bgcolor: m.read ? 'transparent' : 'var(--ek-well)',
        '&:hover': { bgcolor: 'var(--ek-obs3)' },
        '&:hover .chat-msg-tools, & .chat-msg-tools:focus-within': { visibility: 'visible' },
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 30 }}>
        <Box sx={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'baseline', gap: 1 }}>
          <Box sx={{ minWidth: 0, flexShrink: 1 }}>
            <Trunc
              variant="body2"
              sx={{ fontWeight: 800 }}
              color={m.direction === 'out' ? 'text.secondary' : 'text.primary'}
            >
              {m.guild ? `<${m.guild}> ${who}` : who}
            </Trunc>
          </Box>
          <Typography
            variant="caption"
            sx={{ flexShrink: 0, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}
          >
            {formatTime(m.at)}
          </Typography>
        </Box>
        <Box className="chat-msg-tools" sx={{ display: 'flex', flexShrink: 0, visibility: 'hidden' }}>
          <IconAction title="Copy the message" onClick={() => onCopy(m.text)} testId={`${tid}-copy`}>
            <ContentCopyRounded fontSize="small" />
          </IconAction>
          <IconAction
            title={`Reply: copy ${replyTo(m, draft).trim()}`}
            onClick={() => onCopy(replyTo(m, draft))}
            testId={`${tid}-reply`}
          >
            <ReplyRounded fontSize="small" />
          </IconAction>
          {player && <PlayerActions name={player} onCopy={onCopy} testId={tid} />}
        </Box>
      </Box>
      <Trunc variant="body2" lines={lines} color="text.primary">
        {m.text}
      </Trunc>
    </Box>
  );
}

/** Quick replies as one-click pills; each copies its text in the conversation's channel. */
export function QuickReplies({
  replies,
  onPick,
  testId = 'chat-quick',
}: {
  replies: string[];
  onPick: (text: string) => void;
  testId?: string;
}) {
  return (
    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }} data-testid={testId}>
      {replies.map((r, i) => (
        <Pill key={`${i}-${r}`} label={r} onClick={() => onPick(r)} testId={`${testId}-${i}`} />
      ))}
    </Box>
  );
}

/** A small rounded button with one line of text. */
export function Pill({
  label,
  onClick,
  testId,
  title,
}: {
  label: string;
  onClick: () => void;
  testId?: string;
  title?: string;
}) {
  const pill = (
    <ButtonBase
      onClick={onClick}
      data-testid={testId}
      sx={{
        height: 30,
        maxWidth: '100%',
        px: 1.5,
        borderRadius: 999,
        bgcolor: 'var(--ek-obs4)',
        color: 'text.primary',
        fontSize: 13,
        fontWeight: 700,
        '&:hover, &.Mui-focusVisible': { bgcolor: 'var(--ek-blood)' },
      }}
    >
      <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {label}
      </Box>
    </ButtonBase>
  );
  return <Tooltip title={title ?? `Copy "${label}"`}>{pill}</Tooltip>;
}
