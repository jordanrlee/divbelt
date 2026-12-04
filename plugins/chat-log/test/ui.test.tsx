// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { HotkeysState } from '@divbelt/plugin-api/ui';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { defaultPresets } from '../src/shared/presets';
import type { ChatMessage, Conversation } from '../src/shared/types';
import { ChatPage } from '../src/ui/ChatPage';
import { ChatPanel } from '../src/ui/ChatPanel';
import { ToastPanel } from '../src/ui/ToastPanel';

const AT = new Date(2026, 11, 2, 10, 0).getTime();
const message = (over: Partial<ChatMessage>): ChatMessage => ({
  id: 1,
  at: AT,
  channel: 'whisper',
  direction: 'in',
  name: 'Buyer_One',
  guild: null,
  text: 'Hi, I would like to buy your Divine Orb',
  read: false,
  ...over,
});
const convo = (key: string, last: ChatMessage, unread = 0, title = last.name): Conversation => ({
  key,
  channel: last.channel,
  title,
  last,
  unread,
  count: 1,
});

const buyer = message({ id: 1 });
const party = message({ id: 2, channel: 'party', name: 'Partymate', text: 'ready', read: true });
const CONVOS = [convo('whisper:buyer_one', buyer, 1), convo('party', party, 0, 'Party')];
const THREADS: Record<string, ChatMessage[]> = { 'whisper:buyer_one': [buyer], party: [party] };

const keys: HotkeysState = {
  bindings: [
    {
      id: 'chat-log/custom-1',
      pluginId: 'chat-log',
      label: 'Copy custom message 1',
      hotkey: 'Ctrl+Alt+F9',
      defaultHotkey: null,
      gameOnly: true,
    },
  ],
  conflicts: [],
  failed: [],
};

function bridge(over: Record<string, (...a: never[]) => unknown> = {}) {
  const copy = vi.fn((text: string) => ({ ok: true, text }));
  const markRead = vi.fn();
  const fake = installFakeBridge(
    { 'hotkeys:get': () => keys, 'hotkeys:set': () => keys },
    {
      conversations: () => CONVOS,
      messages: (key: string) => THREADS[key] ?? [],
      summary: () => ({ count: 2, unread: 1, lastPartner: 'Buyer_One' }),
      presets: () => defaultPresets(),
      copy,
      'mark-read': markRead,
      'set-custom': vi.fn(),
      'set-quick-replies': vi.fn(),
      'toggle-panel': vi.fn(),
      clear: vi.fn(),
      ...over,
    },
  );
  return { fake, copy, markRead };
}

describe('ChatPage', () => {
  it('lists conversations with unread counts and opens the newest', async () => {
    const { markRead } = bridge();
    renderWithTheme(<ChatPage pluginId="chat-log" pageId="chat" />);
    const row = await screen.findByTestId('chat-convo-whisper:buyer_one');
    expect(within(row).getByText('Buyer_One')).toBeTruthy();
    expect(screen.getByTestId('chat-unread-whisper:buyer_one').textContent).toBe('1');
    expect(await screen.findByTestId('chat-thread')).toBeTruthy();
    expect(screen.getByText('Whisper, 1 line')).toBeTruthy();
    await waitFor(() => expect(markRead).toHaveBeenCalledWith('whisper:buyer_one'));
  });

  it('copies a typed reply, a quick reply and an invite with the right prefix', async () => {
    const { copy } = bridge();
    renderWithTheme(<ChatPage pluginId="chat-log" pageId="chat" />);
    const draft = await screen.findByTestId('chat-draft');
    fireEvent.change(draft, { target: { value: 'Ready, invite sent' } });
    fireEvent.click(screen.getByTestId('chat-copy-reply'));
    await waitFor(() => expect(copy).toHaveBeenLastCalledWith('@Buyer_One Ready, invite sent', false));
    expect(await screen.findByText('Copied - press Enter, Ctrl+V, Enter')).toBeTruthy();
    fireEvent.click(screen.getByTestId('chat-quick-1'));
    await waitFor(() => expect(copy).toHaveBeenLastCalledWith('@Buyer_One Sold, sorry', false));
    fireEvent.click(screen.getByTestId('chat-thread-invite'));
    await waitFor(() => expect(copy).toHaveBeenLastCalledWith('/invite Buyer_One', false));
    fireEvent.click(screen.getByTestId('chat-msg-1-copy'));
    await waitFor(() => expect(copy).toHaveBeenLastCalledWith(buyer.text, false));
  });

  it('replies to a party line in party chat', async () => {
    const { copy } = bridge();
    renderWithTheme(<ChatPage pluginId="chat-log" pageId="chat" />);
    fireEvent.click(await screen.findByTestId('chat-convo-party'));
    await waitFor(() =>
      expect(screen.getByTestId('chat-draft').getAttribute('placeholder')).toBe('Write to party chat'),
    );
    fireEvent.click(await screen.findByTestId('chat-msg-2-reply'));
    await waitFor(() => expect(copy).toHaveBeenLastCalledWith('%', false));
    fireEvent.click(screen.getByTestId('chat-msg-2-tradewith'));
    await waitFor(() => expect(copy).toHaveBeenLastCalledWith('/tradewith Partymate', false));
  });

  it('passes the search and channel to the main side', async () => {
    const conversations = vi.fn(() => CONVOS);
    const { fake } = bridge({ conversations });
    renderWithTheme(<ChatPage pluginId="chat-log" pageId="chat" />);
    fireEvent.change(await screen.findByTestId('chat-search'), { target: { value: 'divine' } });
    await waitFor(() => expect(conversations).toHaveBeenLastCalledWith({ channel: 'all', query: 'divine' }));
    fake.methods.conversations = () => [];
    act(() => fake.emitPlugin('chat-log', 'changed', null));
    expect(await screen.findByText('Nothing matches.')).toBeTruthy();
  });

  it('shows the custom messages with their hotkeys and copies one', async () => {
    const { copy } = bridge();
    renderWithTheme(<ChatPage pluginId="chat-log" pageId="chat" />);
    expect(((await screen.findByTestId('chat-custom-text-1')) as HTMLInputElement).value).toBe(
      'Wait until I say',
    );
    // the hotkeys load apart from the messages
    await waitFor(() => expect(screen.getByTestId('chat-custom-key-1').textContent).toBe('Ctrl+Alt+F9'));
    expect(screen.getByTestId('chat-custom-key-2').textContent).toBe('Not set');
    fireEvent.click(screen.getByTestId('chat-custom-copy-2'));
    await waitFor(() => expect(copy).toHaveBeenLastCalledWith('%Everybody zone in', false));
  });

  it('saves an edited custom message and frees the key of a deleted one', async () => {
    const setCustom = vi.fn();
    const { fake } = bridge({ 'set-custom': setCustom });
    renderWithTheme(<ChatPage pluginId="chat-log" pageId="chat" />);
    fireEvent.change(await screen.findByTestId('chat-custom-text-2'), { target: { value: 'Go go go' } });
    await waitFor(() => expect(setCustom).toHaveBeenCalled());
    expect((setCustom.mock.calls.at(-1) as unknown[])[0]).toMatchObject([
      { slot: 1 },
      { slot: 2, text: 'Go go go' },
      { slot: 3 },
    ]);
    fireEvent.click(screen.getByTestId('chat-custom-delete-1'));
    await waitFor(() => expect(fake.calls).toContainEqual(['hotkeys:set', ['chat-log/custom-1', null]]));
    fireEvent.click(screen.getByTestId('chat-custom-add'));
    expect(await screen.findByTestId('chat-custom-row-1')).toBeTruthy();
  });

  it('asks before clearing the history', async () => {
    const clear = vi.fn();
    bridge({ clear });
    renderWithTheme(<ChatPage pluginId="chat-log" pageId="chat" />);
    await screen.findByTestId('chat-thread');
    fireEvent.click(screen.getByTestId('chat-clear'));
    fireEvent.click(await screen.findByTestId('chat-confirm-clear'));
    await waitFor(() => expect(clear).toHaveBeenCalled());
  });
});

describe('ChatPanel', () => {
  const panelProps = { pluginId: 'chat-log', panelId: 'panel', props: null, openCount: 1 };

  it('lists recent conversations, the unread count and the custom messages', async () => {
    bridge();
    renderWithTheme(<ChatPanel {...panelProps} close={vi.fn()} focusGame={vi.fn()} />);
    expect(await screen.findByTestId('chat-convo-whisper:buyer_one')).toBeTruthy();
    expect(screen.getByTestId('chat-panel-unread').textContent).toBe('1 unread');
    expect((await screen.findByTestId('chat-panel-custom-3')).textContent).toBe("Zone in but don't move");
  });

  it('copies with the note, then closes and hands focus back to the game', async () => {
    const close = vi.fn();
    const focusGame = vi.fn();
    const { copy } = bridge();
    renderWithTheme(<ChatPanel {...panelProps} close={close} focusGame={focusGame} />);
    fireEvent.click(await screen.findByTestId('chat-panel-custom-1'));
    await waitFor(() => expect(copy).toHaveBeenLastCalledWith('%Wait until I say', true));
    await waitFor(() => expect(focusGame).toHaveBeenCalled());
    expect(close).toHaveBeenCalled();
  });

  it('opens a conversation with its lines and quick replies, and goes back', async () => {
    const { copy, markRead } = bridge();
    renderWithTheme(<ChatPanel {...panelProps} close={vi.fn()} focusGame={vi.fn()} />);
    fireEvent.click(await screen.findByTestId('chat-convo-whisper:buyer_one'));
    expect(await screen.findByText(buyer.text)).toBeTruthy();
    await waitFor(() => expect(markRead).toHaveBeenCalledWith('whisper:buyer_one'));
    fireEvent.click(screen.getByTestId('chat-panel-quick-2'));
    await waitFor(() => expect(copy).toHaveBeenLastCalledWith('@Buyer_One Invite sent', true));
    fireEvent.click(screen.getByTestId('chat-panel-back'));
    expect(await screen.findByTestId('chat-panel-list')).toBeTruthy();
  });

  it('does not close when nothing was copied', async () => {
    const close = vi.fn();
    bridge({ copy: () => ({ ok: false, text: 'Nothing to copy' }) });
    renderWithTheme(<ChatPanel {...panelProps} close={close} focusGame={vi.fn()} />);
    fireEvent.click(await screen.findByTestId('chat-panel-custom-1'));
    await new Promise((r) => setTimeout(r, 20));
    expect(close).not.toHaveBeenCalled();
  });
});

describe('ToastPanel', () => {
  it('shows the text it was opened with', () => {
    installFakeBridge();
    renderWithTheme(
      <ToastPanel
        pluginId="chat-log"
        panelId="toast"
        props={{ text: 'Copied - press Enter, Ctrl+V, Enter' }}
        openCount={1}
        close={vi.fn()}
        focusGame={vi.fn()}
      />,
    );
    expect(screen.getByTestId('chat-toast').textContent).toBe('Copied - press Enter, Ctrl+V, Enter');
  });
});
