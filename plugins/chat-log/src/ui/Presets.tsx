import AddRounded from '@mui/icons-material/AddRounded';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import { Box, Typography } from '@mui/material';
import type { HotkeysState } from '@divbelt/plugin-api/ui';
import {
  Card,
  Empty,
  HotkeyInput,
  IconAction,
  invoke,
  ResetButton,
  Select,
  TextInput,
  useLive,
  usePlugin,
} from '@divbelt/ui';
import { useEffect, useRef, useState } from 'react';
import { TARGET_NAME } from '../shared/compose';
import { PLUGIN } from '../shared/manifest';
import { DEFAULT_CUSTOM, freeSlot, QUICK_MAX, slotHotkeyId, SLOT_COUNT, TEXT_MAX } from '../shared/presets';
import type { CustomMessage, Presets, Target } from '../shared/types';

const SAVE_DELAY = 300;
const TARGET_OPTIONS = (Object.keys(TARGET_NAME) as Target[]).map((t) => ({
  value: t,
  label: TARGET_NAME[t],
}));

/** A local copy of a list that saves shortly after the last edit and takes outside changes while idle. */
function useDraft<T>(value: T, save: (v: T) => Promise<unknown>): [T, (v: T) => void] {
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  const [pending, setPending] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(value);
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  if (value !== seen) {
    setSeen(value);
    if (!pending) setDraft(value);
  }
  useEffect(
    () => () => {
      // saves a pending edit when the editor goes away
      if (!timer.current) return;
      clearTimeout(timer.current);
      void saveRef.current(latest.current);
    },
    [],
  );
  const edit = (v: T) => {
    latest.current = v;
    setDraft(v);
    setPending(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      void saveRef.current(latest.current).finally(() => {
        if (!timer.current) setPending(false);
      });
    }, SAVE_DELAY);
  };
  return [draft, edit];
}

const hotkeyId = (slot: number) => `${PLUGIN}/${slotHotkeyId(slot)}`;

/** Messages the user writes once and copies with a button or a hotkey. */
export function CustomMessagesCard({
  presets,
  onCopy,
}: {
  presets: Presets;
  onCopy: (m: CustomMessage) => void;
}) {
  const api = usePlugin(PLUGIN);
  const [list, edit] = useDraft(presets.custom, (v) => api.invoke('set-custom', v));
  const keys = useLive(
    () => invoke('hotkeys:get'),
    'hotkeys:state',
    (p: HotkeysState) => p,
  );
  const [error, setError] = useState<string | null>(null);
  const conflicted = new Set(keys?.conflicts.flatMap((c) => c.ids) ?? []);
  const binding = (slot: number) => keys?.bindings.find((b) => b.id === hotkeyId(slot))?.hotkey ?? null;
  const slot = freeSlot(list);

  const setKey = (s: number, v: string | null) =>
    void invoke('hotkeys:set', hotkeyId(s), v).then(
      () => setError(null),
      (e: unknown) => setError(e instanceof Error ? e.message : String(e)),
    );
  const add = () => {
    if (slot === null) return;
    const id = list.reduce((m, x) => Math.max(m, x.id), 0) + 1;
    edit([...list, { id, text: '', target: 'party', slot }]);
  };
  const patch = (id: number, p: Partial<CustomMessage>) =>
    edit(list.map((m) => (m.id === id ? { ...m, ...p } : m)));
  const remove = (m: CustomMessage) => {
    edit(list.filter((x) => x.id !== m.id));
    if (binding(m.slot)) setKey(m.slot, null);
  };

  const reset = () => {
    // keys on slots the default messages do not use would copy nothing
    const kept = new Set(DEFAULT_CUSTOM.map((m) => m.slot));
    for (const m of list) if (!kept.has(m.slot) && binding(m.slot)) setKey(m.slot, null);
    void api.invoke('reset-custom');
  };

  return (
    <Card
      title="Custom messages"
      count={list.length}
      hint="Give a message a hotkey; the key copies it with its channel, ready to paste"
      testId="chat-custom"
      actions={
        <>
          <ResetButton onReset={reset} label="Reset" />
          <IconAction
            title={slot === null ? `Up to ${SLOT_COUNT} messages` : 'Add a message'}
            onClick={add}
            disabled={slot === null}
            testId="chat-custom-add"
          >
            <AddRounded fontSize="small" />
          </IconAction>
        </>
      }
    >
      {conflicted.size > 0 && list.some((m) => conflicted.has(hotkeyId(m.slot))) && (
        <Typography
          variant="body2"
          sx={{ color: 'var(--ek-crit)', mb: 1 }}
          data-testid="chat-custom-conflict"
        >
          A key in red is used twice. Both stay off until you change one.
        </Typography>
      )}
      {error && (
        <Typography variant="body2" sx={{ color: 'var(--ek-crit)', mb: 1 }}>
          {error}
        </Typography>
      )}
      {list.length === 0 && <Empty>No custom messages. Add one with the plus button.</Empty>}
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
        {list.map((m) => (
          <Box
            key={m.id}
            data-testid={`chat-custom-row-${m.slot}`}
            sx={{ display: 'flex', alignItems: 'center', gap: 1, minHeight: 44 }}
          >
            <Select
              value={m.target}
              options={TARGET_OPTIONS}
              onChange={(v) => patch(m.id, { target: v as Target })}
              width={150}
              testId={`chat-custom-target-${m.slot}`}
            />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <TextInput
                value={m.text}
                onChange={(text) => patch(m.id, { text })}
                placeholder="Message"
                width="100%"
                maxLength={TEXT_MAX}
                testId={`chat-custom-text-${m.slot}`}
              />
            </Box>
            <HotkeyInput
              value={binding(m.slot)}
              conflict={conflicted.has(hotkeyId(m.slot))}
              onChange={(v) => setKey(m.slot, v)}
              testId={`chat-custom-key-${m.slot}`}
            />
            <IconAction
              title="Copy the message"
              onClick={() => onCopy(m)}
              disabled={!m.text.trim()}
              testId={`chat-custom-copy-${m.slot}`}
            >
              <ContentCopyRounded fontSize="small" />
            </IconAction>
            <IconAction title="Delete" onClick={() => remove(m)} testId={`chat-custom-delete-${m.slot}`}>
              <DeleteOutlineRounded fontSize="small" />
            </IconAction>
          </Box>
        ))}
      </Box>
    </Card>
  );
}

/** Short replies the conversation view offers as one-click pills. */
export function QuickRepliesCard({ presets }: { presets: Presets }) {
  const api = usePlugin(PLUGIN);
  const [list, edit] = useDraft(presets.quickReplies, (v) => api.invoke('set-quick-replies', v));
  return (
    <Card
      title="Quick replies"
      count={list.length}
      hint="Shown under each conversation; a click copies the reply"
      testId="chat-quick-edit"
      actions={
        <>
          <ResetButton onReset={() => void api.invoke('reset-quick')} label="Reset" />
          <IconAction
            title={list.length >= QUICK_MAX ? `Up to ${QUICK_MAX} replies` : 'Add a reply'}
            onClick={() => edit([...list, ''])}
            disabled={list.length >= QUICK_MAX}
            testId="chat-quick-add"
          >
            <AddRounded fontSize="small" />
          </IconAction>
        </>
      }
    >
      {list.length === 0 && <Empty>No quick replies. Add one with the plus button.</Empty>}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 1 }}>
        {list.map((r, i) => (
          <Box key={i} sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <TextInput
                value={r}
                onChange={(v) => edit(list.map((x, j) => (j === i ? v : x)))}
                placeholder="Reply"
                width="100%"
                maxLength={TEXT_MAX}
                testId={`chat-quick-text-${i}`}
              />
            </Box>
            <IconAction
              title="Delete"
              onClick={() => edit(list.filter((_x, j) => j !== i))}
              testId={`chat-quick-delete-${i}`}
            >
              <DeleteOutlineRounded fontSize="small" />
            </IconAction>
          </Box>
        ))}
      </Box>
    </Card>
  );
}
