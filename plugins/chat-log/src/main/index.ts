import { parseChatLine } from '@divbelt/client-log';
import { definePlugin, type MainContext } from '@divbelt/plugin-api';
import { cleanText, COPY_HINT, customText, prefixed } from '../shared/compose';
import { HISTORY_MAX, HISTORY_MIN, manifest, PANEL, TOAST } from '../shared/manifest';
import { cleanCustom, cleanQuickReplies, defaultPresets, SLOT_COUNT, slotHotkeyId } from '../shared/presets';
import type { Channel, ChatFilter, CopyResult, CustomMessage, Presets } from '../shared/types';
import { CHANNELS } from '../shared/types';
import { ChatHistory, MIGRATIONS } from './history';
import { addChatTools } from './tools';

const PRESETS_KEY = 'presets';
const SELF_KEY = 'self';
const TOAST_MS = 2500;

const asFilter = (f: unknown): ChatFilter => {
  const r = (f ?? {}) as Partial<ChatFilter>;
  const channel = CHANNELS.includes(r.channel as Channel) ? (r.channel as Channel) : 'all';
  return { channel, query: typeof r.query === 'string' ? r.query.slice(0, 100) : '' };
};

/** Wires the chat history, presets, copy actions and hotkeys to a plugin context. */
export function wire(ctx: MainContext): { dispose(): void } {
  const history = new ChatHistory(ctx.db);
  let toastTimer: ReturnType<typeof setTimeout> | null = null;

  const settings = () => ctx.settings.get();
  const limit = () => {
    const v = settings().historyLimit;
    return typeof v === 'number' ? Math.min(HISTORY_MAX, Math.max(HISTORY_MIN, v)) : 2000;
  };
  const keeps = (c: Channel) => c === 'whisper' || settings()[c] === true;
  const self = () => ctx.store.get<string | null>(SELF_KEY, null);

  const presets = (): Presets => {
    const raw = ctx.store.get<Partial<Presets> | null>(PRESETS_KEY, null);
    if (!raw) return defaultPresets();
    return { quickReplies: cleanQuickReplies(raw.quickReplies), custom: cleanCustom(raw.custom) };
  };
  const savePresets = (p: Presets) => {
    ctx.store.set(PRESETS_KEY, p);
    ctx.emit('presets');
    return presets();
  };

  const toast = (text: string) => {
    if (settings().toast === false) return;
    if (toastTimer) clearTimeout(toastTimer);
    ctx.overlay.open(TOAST, { text });
    toastTimer = setTimeout(() => {
      toastTimer = null;
      ctx.overlay.close(TOAST);
    }, TOAST_MS);
  };

  /** One clipboard write per call; nothing is sent to the game. */
  const copy = async (text: string, note: boolean): Promise<CopyResult> => {
    if (!cleanText(text)) return { ok: false, text: 'Nothing to copy' };
    await ctx.services.clipboard.writeText(text);
    if (note) toast(`Copied - ${COPY_HINT}`);
    return { ok: true, text };
  };
  const fail = (text: string, note: boolean): CopyResult => {
    if (note) toast(text);
    return { ok: false, text };
  };

  const copyCustom = async (m: CustomMessage | undefined): Promise<CopyResult> => {
    if (!m || !cleanText(m.text)) return fail('No message on this key yet', true);
    const out = customText(m, history.lastWhisperPartner());
    return out.ok ? copy(out.text, true) : fail(out.text, true);
  };

  ctx.bus.on('character:level', (e) => ctx.store.set(SELF_KEY, e.character));
  ctx.bus.on('clientlog:line', ({ text, at }) => {
    const line = parseChatLine(text);
    if (!line || !keeps(line.channel)) return;
    const mine = line.channel !== 'whisper' && line.name === self();
    history.add(
      {
        at: line.at ?? at,
        channel: line.channel,
        direction: mine ? 'out' : line.direction,
        name: line.name,
        guild: line.guild,
        text: line.text,
      },
      limit(),
    );
    ctx.emit('changed');
  });

  ctx.handle('conversations', (filter: ChatFilter) => history.conversations(asFilter(filter)));
  ctx.handle('messages', (key: string, query: string) =>
    typeof key === 'string' ? history.messages(key, typeof query === 'string' ? query : '') : [],
  );
  ctx.handle('mark-read', (key: string | null) => {
    if (history.markRead(typeof key === 'string' ? key : null) > 0) ctx.emit('changed');
  });
  ctx.handle('clear', () => {
    history.clear();
    ctx.emit('changed');
  });
  ctx.handle('summary', () => ({
    count: history.count(),
    unread: history.unread(),
    lastPartner: history.lastWhisperPartner(),
  }));
  ctx.handle('copy', (text: string, note: boolean) =>
    copy(typeof text === 'string' ? text : '', note === true),
  );
  ctx.handle('presets', () => presets());
  addChatTools(ctx, history, copy);
  ctx.handle('set-quick-replies', (list: string[]) =>
    savePresets({ ...presets(), quickReplies: cleanQuickReplies(list) }),
  );
  ctx.handle('set-custom', (list: CustomMessage[]) =>
    savePresets({ ...presets(), custom: cleanCustom(list) }),
  );
  ctx.handle('reset-custom', () => savePresets({ ...presets(), custom: defaultPresets().custom }));
  ctx.handle('reset-quick', () => savePresets({ ...presets(), quickReplies: defaultPresets().quickReplies }));
  ctx.handle('toggle-panel', () => ctx.overlay.toggle(PANEL));

  ctx.hotkeys.on('toggle', () => ctx.overlay.toggle(PANEL));
  ctx.hotkeys.on('reply-last', () => {
    const name = history.lastWhisperPartner();
    if (!name) return void fail('No whisper yet to reply to', true);
    void ctx.services.clipboard.writeText(prefixed('whisper', '', name));
    toast(`Copied @${name} - press Enter, Ctrl+V, then type`);
  });
  for (let slot = 1; slot <= SLOT_COUNT; slot++)
    ctx.hotkeys.on(slotHotkeyId(slot), () => {
      void copyCustom(presets().custom.find((m) => m.slot === slot));
    });

  return {
    dispose() {
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = null;
    },
  };
}

let wired: { dispose(): void } | null = null;

export default definePlugin({
  manifest,
  migrations: MIGRATIONS,
  activate(ctx) {
    wired = wire(ctx);
  },
  deactivate() {
    wired?.dispose();
    wired = null;
  },
});
