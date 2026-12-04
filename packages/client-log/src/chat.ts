import { parseStamp } from './parse';

export type ChatChannel = 'whisper' | 'party' | 'guild' | 'local' | 'global' | 'trade';

export interface ChatLine {
  channel: ChatChannel;
  /** "out" only for a whisper the player sent; every other line is "in". */
  direction: 'in' | 'out';
  /** The other player for a whisper, else the sender. */
  name: string;
  /** The sender's guild tag, when the line shows one. */
  guild: string | null;
  text: string;
  at: number | null;
}

const BODY = /\[INFO Client \d+\] (.+)$/;
const WHISPER = /^@(From|To) (?:<([^>]*)> )?([^\s:<>]+): (.*)$/;
const PREFIXED = /^([%&#$])(?:<([^>]*)> )?([^\s:<>]+): (.*)$/;
const LOCAL = /^(?:<([^>]*)> )?([^\s:<>[\]@%&#$][^\s:<>]*): (.*)$/;
const PREFIX_CHANNEL: Record<string, ChatChannel> = { '%': 'party', '&': 'guild', '#': 'global', $: 'trade' };

/** Parses one Client.txt chat line; null for any other line. Local lines also carry NPC speech. */
export function parseChatLine(raw: string): ChatLine | null {
  const line = raw.replace(/\r$/, '');
  const body = BODY.exec(line)?.[1];
  if (!body) return null;
  const at = parseStamp(line);
  const w = WHISPER.exec(body);
  if (w)
    return {
      channel: 'whisper',
      direction: w[1] === 'To' ? 'out' : 'in',
      name: w[3]!,
      guild: w[2] || null,
      text: w[4]!,
      at,
    };
  const p = PREFIXED.exec(body);
  if (p)
    return {
      channel: PREFIX_CHANNEL[p[1]!]!,
      direction: 'in',
      name: p[3]!,
      guild: p[2] || null,
      text: p[4]!,
      at,
    };
  const l = LOCAL.exec(body);
  if (l) return { channel: 'local', direction: 'in', name: l[2]!, guild: l[1] || null, text: l[3]!, at };
  return null;
}
