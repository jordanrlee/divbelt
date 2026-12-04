import CloseRounded from '@mui/icons-material/CloseRounded';
import DeleteSweepRounded from '@mui/icons-material/DeleteSweepRounded';
import DoneAllRounded from '@mui/icons-material/DoneAllRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import { Box, Button, Dialog, Typography } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import { Card, Empty, IconAction, Page, Select, TextInput, usePlugin, usePluginData } from '@divbelt/ui';
import { useEffect, useRef, useState } from 'react';
import { CHANNEL_NAME } from '../shared/types';
import { COPY_HINT, customText, replyTo } from '../shared/compose';
import { PLUGIN } from '../shared/manifest';
import { TEXT_MAX, usableReplies } from '../shared/presets';
import type { Channel, ChatFilter, ChatMessage, Conversation, CustomMessage, Presets } from '../shared/types';
import {
  CHANNEL_OPTIONS,
  ConversationRow,
  markRead,
  MessageRow,
  PlayerActions,
  QuickReplies,
  SearchField,
  useCopy,
  useVisible,
} from './parts';
import { CustomMessagesCard, QuickRepliesCard } from './Presets';

const LIST_HEIGHT = 520;
const THREAD_MIN = 300;
const EVENTS = ['changed'];

interface Summary {
  count: number;
  unread: number;
  lastPartner: string | null;
}

/** The Chat log page: conversations, one conversation with reply tools, and the user's own messages. */
export function ChatPage(_props: PageProps) {
  const api = usePlugin(PLUGIN);
  const [filter, setFilter] = useState<ChatFilter>({ channel: 'all', query: '' });
  const convos = usePluginData<Conversation[]>(PLUGIN, 'conversations', [filter], EVENTS);
  const summary = usePluginData<Summary>(PLUGIN, 'summary', [], EVENTS);
  const presets = usePluginData<Presets>(PLUGIN, 'presets', [], ['presets']);
  const [picked, setPicked] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const { copy, last } = useCopy(false);
  const list = convos.data ?? [];
  const selected = list.find((c) => c.key === picked) ?? list[0] ?? null;
  // keeps the shown conversation when a newer one arrives on top
  if (selected && selected.key !== picked) setPicked(selected.key);

  const copyCustom = (m: CustomMessage) => {
    const out = customText(m, summary.data?.lastPartner ?? null);
    if (out.ok) void copy(out.text);
  };

  return (
    <Page
      title="Chat log"
      sub="Whispers, party and guild chat from the game, ready to reply with one click"
      actions={
        <>
          <Typography
            variant="body2"
            data-testid="chat-copied"
            sx={{
              width: 300,
              textAlign: 'right',
              color: last?.ok === false ? 'var(--ek-crit)' : 'var(--ek-good)',
              visibility: last ? 'visible' : 'hidden',
            }}
            noWrap
          >
            {last?.ok ? `Copied - ${COPY_HINT}` : (last?.text ?? 'Copied')}
          </Typography>
          <IconAction
            title="Mark everything read"
            onClick={() => void api.invoke('mark-read', null)}
            disabled={!summary.data?.unread}
            testId="chat-read-all"
          >
            <DoneAllRounded fontSize="small" />
          </IconAction>
          <IconAction title="Show or hide the chat log panel" onClick={() => void api.invoke('toggle-panel')}>
            <VisibilityRounded fontSize="small" />
          </IconAction>
          <IconAction
            title="Clear the history"
            onClick={() => setConfirm(true)}
            disabled={!summary.data?.count}
            testId="chat-clear"
          >
            <DeleteSweepRounded fontSize="small" />
          </IconAction>
        </>
      }
    >
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '320px minmax(0, 1fr)' } }}>
        <Card title="Conversations" count={list.length} testId="chat-convos">
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <SearchField
              value={filter.query}
              onChange={(query) => setFilter((f) => ({ ...f, query }))}
              placeholder="Search names and messages"
              testId="chat-search"
            />
            <Select
              value={filter.channel}
              options={CHANNEL_OPTIONS}
              onChange={(v) => setFilter((f) => ({ ...f, channel: v as Channel | 'all' }))}
              width="100%"
              testId="chat-channel"
            />
            <Box sx={{ height: LIST_HEIGHT - 96, overflowY: 'auto' }} data-testid="chat-convo-list">
              {convos.data && list.length === 0 && (
                <Empty>
                  {filter.query || filter.channel !== 'all'
                    ? 'Nothing matches.'
                    : 'No chat yet. Whispers, party and guild lines show here as they arrive.'}
                </Empty>
              )}
              {list.map((c) => (
                <ConversationRow
                  key={c.key}
                  convo={c}
                  selected={c.key === selected?.key}
                  onPick={() => setPicked(c.key)}
                />
              ))}
            </Box>
          </Box>
        </Card>
        {selected ? (
          <Thread
            key={selected.key}
            convo={selected}
            query={filter.query}
            replies={usableReplies(presets.data?.quickReplies ?? [])}
            onCopy={(t) => void copy(t)}
          />
        ) : (
          <Card title="Conversation" hint="Pick a conversation to read and reply">
            <Empty>Nothing to show.</Empty>
          </Card>
        )}
      </Box>
      {presets.data && <CustomMessagesCard presets={presets.data} onCopy={copyCustom} />}
      {presets.data && <QuickRepliesCard presets={presets.data} />}
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        slotProps={{ paper: { sx: { borderRadius: 'var(--ek-r-panel)', width: 400, p: 2.5 } } }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
          <Typography variant="h3" sx={{ flex: 1 }}>
            Clear the history
          </Typography>
          <IconAction title="Close" onClick={() => setConfirm(false)}>
            <CloseRounded fontSize="small" />
          </IconAction>
        </Box>
        <Typography color="text.secondary" variant="body2">
          Delete every saved chat line for good? Custom messages and quick replies stay.
        </Typography>
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2.5 }}>
          <Button variant="outlined" onClick={() => setConfirm(false)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            data-testid="chat-confirm-clear"
            onClick={() => {
              setConfirm(false);
              setPicked(null);
              void api.invoke('clear');
            }}
          >
            Clear
          </Button>
        </Box>
      </Dialog>
    </Page>
  );
}

/** One conversation: its lines, newest at the bottom, and a reply box with quick replies. */
function Thread({
  convo,
  query,
  replies,
  onCopy,
}: {
  convo: Conversation;
  query: string;
  replies: string[];
  onCopy: (text: string) => void;
}) {
  const { data } = usePluginData<ChatMessage[]>(PLUGIN, 'messages', [convo.key, query], EVENTS);
  const [draft, setDraft] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const lastId = data?.at(-1)?.id ?? null;
  const partner = convo.channel === 'whisper' ? convo.title : null;
  const target = { channel: convo.channel, name: convo.title };

  const visible = useVisible();
  // marks read on open and when a new line arrives in the shown conversation
  useEffect(() => {
    if (visible && convo.unread > 0) void markRead(convo.key);
  }, [visible, convo.key, convo.unread]);
  useEffect(() => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lastId]);

  return (
    <Card
      title={convo.title}
      hint={`${partner ? 'Whisper, ' : ''}${convo.count} ${convo.count === 1 ? 'line' : 'lines'}`}
      testId="chat-thread"
      actions={partner ? <PlayerActions name={partner} onCopy={onCopy} testId="chat-thread" /> : undefined}
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, height: '100%' }}>
        <Box
          ref={box}
          sx={{ flex: '1 1 0', minHeight: THREAD_MIN, overflowY: 'auto' }}
          data-testid="chat-thread-lines"
        >
          {data && data.length === 0 && <Empty>No line here matches the search.</Empty>}
          {data?.map((m) => (
            <MessageRow key={m.id} m={m} draft={draft} onCopy={onCopy} />
          ))}
        </Box>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <TextInput
              value={draft}
              onChange={setDraft}
              placeholder={
                partner ? `Reply to ${partner}` : `Write to ${CHANNEL_NAME[convo.channel].toLowerCase()} chat`
              }
              width="100%"
              maxLength={TEXT_MAX}
              onEnter={() => onCopy(replyTo(target, draft))}
              testId="chat-draft"
            />
          </Box>
          <Button
            variant="contained"
            onClick={() => onCopy(replyTo(target, draft))}
            data-testid="chat-copy-reply"
            sx={{ flexShrink: 0, width: 120 }}
          >
            Copy reply
          </Button>
        </Box>
        <QuickReplies replies={replies} onPick={(r) => onCopy(replyTo(target, r))} />
      </Box>
    </Card>
  );
}
