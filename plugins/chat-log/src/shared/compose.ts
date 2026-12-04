import type { Channel, ChatMessage, CopyResult, CustomMessage, Target } from './types';
import { CHANNEL_NAME } from './types';

/** What to do after a copy, shown in the toast and next to copy buttons. */
export const COPY_HINT = 'press Enter, Ctrl+V, Enter';

export type Command = 'invite' | 'kick' | 'tradewith';

export const COMMAND_LABEL: Record<Command, string> = {
  invite: 'Invite to party',
  kick: 'Kick from party',
  tradewith: 'Trade with',
};

const PREFIX: Record<Channel, string> = {
  whisper: '@',
  party: '%',
  guild: '&',
  local: '',
  global: '#',
  trade: '$',
};

/** One line of chat text: line breaks and repeated spaces fold into one space. */
export const cleanText = (s: string): string => s.replace(/\s+/g, ' ').trim();

export const conversationKey = (channel: Channel, name: string): string =>
  channel === 'whisper' ? `whisper:${name.toLowerCase()}` : channel;

export const conversationTitle = (channel: Channel, name: string): string =>
  channel === 'whisper' ? name : CHANNEL_NAME[channel];

/** Chat text with the channel prefix; an empty text gives only the prefix, ready to type after. */
export function prefixed(channel: Channel, text: string, to?: string): string {
  const body = cleanText(text);
  if (channel === 'whisper') return `@${to ?? ''} ${body}`;
  return `${PREFIX[channel]}${body}`;
}

/** The reply to a message, in the same channel; a whisper goes back to its partner. */
export const replyTo = (m: Pick<ChatMessage, 'channel' | 'name'>, text = ''): string =>
  prefixed(m.channel, text, m.name);

export const command = (cmd: Command, name: string): string => `/${cmd} ${name}`;

export const TARGET_NAME: Record<Target, string> = {
  party: 'Party',
  guild: 'Guild',
  'whisper-last': 'Last whisper',
  local: 'Local',
};

/** The clipboard text of a custom message; fails for a whisper when no partner is known. */
export function customText(
  m: Pick<CustomMessage, 'text' | 'target'>,
  lastPartner: string | null,
): CopyResult {
  if (m.target === 'whisper-last') {
    if (!lastPartner) return { ok: false, text: 'No whisper yet to reply to' };
    return { ok: true, text: prefixed('whisper', m.text, lastPartner) };
  }
  return { ok: true, text: prefixed(m.target, m.text) };
}

const pad = (n: number) => String(n).padStart(2, '0');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "14:05" for today, "Dec 1 14:05" for another day. */
export function formatTime(at: number, now: number = Date.now()): string {
  const d = new Date(at);
  const n = new Date(now);
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const today =
    d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
  return today ? hm : `${MONTHS[d.getMonth()]} ${d.getDate()} ${hm}`;
}
