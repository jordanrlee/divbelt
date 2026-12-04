export type Channel = 'whisper' | 'party' | 'guild' | 'local' | 'global' | 'trade';

export const CHANNELS: readonly Channel[] = ['whisper', 'party', 'guild', 'local', 'global', 'trade'];

export const CHANNEL_NAME: Record<Channel, string> = {
  whisper: 'Whisper',
  party: 'Party',
  guild: 'Guild',
  local: 'Local',
  global: 'Global',
  trade: 'Trade',
};

export interface ChatMessage {
  id: number;
  at: number;
  channel: Channel;
  /** "out" for a whisper the player sent or a line the player wrote. */
  direction: 'in' | 'out';
  /** The other player for a whisper, else the sender. */
  name: string;
  guild: string | null;
  text: string;
  read: boolean;
}

export interface Conversation {
  /** "whisper:<name in lower case>" for a whisper partner, else the channel. */
  key: string;
  channel: Channel;
  /** The partner of a whisper conversation, else the channel name. */
  title: string;
  last: ChatMessage;
  unread: number;
  count: number;
}

export interface ChatFilter {
  channel: Channel | 'all';
  query: string;
}

/** Where a custom message goes; "whisper-last" goes to the last whisper partner. */
export type Target = 'party' | 'guild' | 'whisper-last' | 'local';

export interface CustomMessage {
  id: number;
  text: string;
  target: Target;
  /** The hotkey slot, 1 to SLOT_COUNT; stays with the message when the list order changes. */
  slot: number;
}

export interface Presets {
  quickReplies: string[];
  custom: CustomMessage[];
}

export interface CopyResult {
  ok: boolean;
  /** The text put on the clipboard, or why nothing was copied. */
  text: string;
}
