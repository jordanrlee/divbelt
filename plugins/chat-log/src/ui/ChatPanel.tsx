import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Typography } from '@mui/material';
import type { HotkeysState, PanelProps } from '@divbelt/plugin-api/ui';
import { Empty, IconAction, invoke, Label, Trunc, useLive, usePluginData } from '@divbelt/ui';
import { useEffect, useRef, useState } from 'react';
import { customText, replyTo } from '../shared/compose';
import { PLUGIN } from '../shared/manifest';
import { slotHotkeyId, usableReplies } from '../shared/presets';
import type { ChatMessage, Conversation, CustomMessage, Presets } from '../shared/types';
import { CHANNEL_NAME } from '../shared/types';
import { ConversationRow, markRead, MessageRow, Pill, PlayerActions, QuickReplies, useCopy } from './parts';

const EVENTS = ['changed'];
const RECENT = 12;
const LINES = 50;

/** Recent conversations over the game; each action copies one line, then closes the panel. */
export function ChatPanel({ close, focusGame, openCount }: PanelProps) {
  const convos = usePluginData<Conversation[]>(
    PLUGIN,
    'conversations',
    [{ channel: 'all', query: '' }],
    EVENTS,
  );
  const presets = usePluginData<Presets>(PLUGIN, 'presets', [], ['presets']);
  const summary = usePluginData<{ lastPartner: string | null }>(PLUGIN, 'summary', [], EVENTS);
  const [open, setOpen] = useState<{ key: string; at: number } | null>(null);
  const { copy } = useCopy(true);
  const list = (convos.data ?? []).slice(0, RECENT);
  const unread = (convos.data ?? []).reduce((n, c) => n + c.unread, 0);
  // each opening starts at the list
  const convo = open && open.at === openCount ? (list.find((c) => c.key === open.key) ?? null) : null;

  // a copy closes the panel and hands focus back, so Enter, Ctrl+V, Enter can follow at once
  const send = (text: string) =>
    void copy(text).then((r) => {
      if (!r.ok) return;
      close();
      focusGame();
    });
  const sendCustom = (m: CustomMessage) => {
    const out = customText(m, summary.data?.lastPartner ?? null);
    if (out.ok) send(out.text);
  };

  return (
    <Box
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', p: 1.5, gap: 1 }}
      data-testid="chat-panel"
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, height: 44, pl: convo ? 0 : 1 }}>
        {convo && (
          <IconAction title="Back to conversations" onClick={() => setOpen(null)} testId="chat-panel-back">
            <ArrowBackRounded fontSize="small" />
          </IconAction>
        )}
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Trunc variant="h3">{convo ? convo.title : 'Chat log'}</Trunc>
          {convo && <Trunc variant="caption">{CHANNEL_NAME[convo.channel]}</Trunc>}
        </Box>
        <Typography
          variant="caption"
          data-testid="chat-panel-unread"
          sx={{ flexShrink: 0, pr: 0.5, visibility: !convo && unread > 0 ? 'visible' : 'hidden' }}
        >
          {`${unread} unread`}
        </Typography>
        {convo?.channel === 'whisper' && (
          <PlayerActions name={convo.title} onCopy={send} testId="chat-panel" />
        )}
        <IconAction title="Close" onClick={close} testId="chat-panel-close">
          <CloseRounded fontSize="small" />
        </IconAction>
      </Box>
      {convo ? (
        <PanelThread convo={convo} replies={usableReplies(presets.data?.quickReplies ?? [])} onCopy={send} />
      ) : (
        <>
          <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }} data-testid="chat-panel-list">
            {convos.data && list.length === 0 && (
              <Empty>No chat yet. Whispers and party lines show here.</Empty>
            )}
            {list.map((c) => (
              <ConversationRow
                key={c.key}
                convo={c}
                selected={false}
                height={52}
                onPick={() => setOpen({ key: c.key, at: openCount })}
              />
            ))}
          </Box>
          <CustomPills presets={presets.data} onCopy={sendCustom} />
        </>
      )}
    </Box>
  );
}

function PanelThread({
  convo,
  replies,
  onCopy,
}: {
  convo: Conversation;
  replies: string[];
  onCopy: (text: string) => void;
}) {
  const { data } = usePluginData<ChatMessage[]>(PLUGIN, 'messages', [convo.key, ''], EVENTS);
  const box = useRef<HTMLDivElement>(null);
  const lastId = data?.at(-1)?.id ?? null;
  const target = { channel: convo.channel, name: convo.title };
  useEffect(() => {
    if (convo.unread > 0) void markRead(convo.key);
  }, [convo.key, convo.unread]);
  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lastId]);
  return (
    <>
      <Box ref={box} sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }} data-testid="chat-panel-lines">
        {data?.slice(-LINES).map((m) => (
          <MessageRow key={m.id} m={m} draft="" onCopy={onCopy} lines={3} />
        ))}
      </Box>
      <Box sx={{ px: 0.5 }}>
        <QuickReplies
          replies={replies}
          onPick={(r) => onCopy(replyTo(target, r))}
          testId="chat-panel-quick"
        />
      </Box>
    </>
  );
}

/** The user's custom messages as pills; the tooltip names the target and the hotkey. */
function CustomPills({ presets, onCopy }: { presets: Presets | null; onCopy: (m: CustomMessage) => void }) {
  const keys = useLive(
    () => invoke('hotkeys:get'),
    'hotkeys:state',
    (p: HotkeysState) => p,
  );
  const msgs = (presets?.custom ?? []).filter((m) => m.text.trim());
  if (msgs.length === 0) return null;
  const keyOf = (slot: number) =>
    keys?.bindings.find((b) => b.id === `${PLUGIN}/${slotHotkeyId(slot)}`)?.hotkey ?? null;
  return (
    <Box sx={{ px: 0.5, pt: 0.5 }} data-testid="chat-panel-custom">
      <Label>Your messages</Label>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
        {msgs.map((m) => {
          const key = keyOf(m.slot);
          return (
            <Pill
              key={m.id}
              label={m.text}
              onClick={() => onCopy(m)}
              testId={`chat-panel-custom-${m.slot}`}
              title={`Copy to ${m.target === 'whisper-last' ? 'the last whisper' : `${m.target} chat`}${key ? `, or press ${key}` : ''}`}
            />
          );
        })}
      </Box>
    </Box>
  );
}
