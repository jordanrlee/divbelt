import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseChatLine, parseLine, type ChatLine } from '../src';

const lines = readFileSync(join(__dirname, 'fixtures', 'chat.txt'), 'utf8').split('\n');
const stamp = (h: number, m: number, s: number) => new Date(2026, 11, 2, h, m, s).getTime();
const line = (body: string) => `2026/12/02 10:01:00 1 abc [INFO Client 100] ${body}`;

describe('parseChatLine', () => {
  it('reads an incoming whisper with its time', () => {
    expect(parseChatLine(lines[9]!)).toEqual<ChatLine>({
      channel: 'whisper',
      direction: 'in',
      name: 'Buyer_One',
      guild: null,
      text: 'Hi, I would like to buy your Divine Orb listed for 1 exalted in Standard (stash tab "~price"; position: left 1, top 2)',
      at: stamp(10, 1, 0),
    });
  });

  it('reads an outgoing whisper', () => {
    expect(parseChatLine(lines[10]!)).toMatchObject({
      channel: 'whisper',
      direction: 'out',
      name: 'Buyer_One',
      text: 'Sure, invite sent',
    });
  });

  it('reads the guild tag of a whisper', () => {
    expect(parseChatLine(lines[11]!)).toMatchObject({
      name: 'Raider',
      guild: 'CARRY',
      text: 'wts boss kill?',
    });
  });

  it('reads party, guild, global and trade lines', () => {
    expect(parseChatLine(lines[12]!)).toMatchObject({
      channel: 'party',
      direction: 'in',
      name: 'Partymate',
      text: 'ready when you are',
    });
    expect(parseChatLine(lines[13]!)).toMatchObject({ channel: 'guild', name: 'Guildie', guild: 'CARRY' });
    expect(parseChatLine(lines[14]!)).toMatchObject({ channel: 'guild', name: 'Guildmate', guild: null });
    expect(parseChatLine(lines[15]!)).toMatchObject({
      channel: 'global',
      name: 'Shouter',
      text: 'hello world: with a colon',
    });
    expect(parseChatLine(lines[16]!)).toMatchObject({ channel: 'trade', name: 'Seller' });
  });

  it('reads local lines with and without a tag', () => {
    expect(parseChatLine(lines[17]!)).toMatchObject({ channel: 'local', name: 'Neighbor', text: 'hi there' });
    expect(parseChatLine(lines[18]!)).toMatchObject({ channel: 'local', name: 'Tagged', guild: 'CARRY' });
  });

  it('ignores system, debug, zone and NPC lines with spaces in the name', () => {
    for (const l of lines.slice(0, 9)) expect(parseChatLine(l)).toBeNull();
    expect(parseChatLine(lines[19]!)).toBeNull();
    expect(parseChatLine('')).toBeNull();
  });

  it('finds exactly the chat lines of the fixture', () => {
    const chat = lines.map(parseChatLine).filter((c) => c !== null);
    expect(chat.map((c) => c.channel)).toEqual([
      'whisper',
      'whisper',
      'whisper',
      'party',
      'guild',
      'guild',
      'global',
      'trade',
      'local',
      'local',
    ]);
  });

  it('keeps a CR-terminated line and an empty message apart', () => {
    expect(parseChatLine(`${line('%Mate: go')}\r`)).toMatchObject({ text: 'go' });
    expect(parseChatLine(line('%Mate:'))).toBeNull();
  });

  it('never turns chat into a zone or level event', () => {
    for (const l of lines.slice(9, 19)) expect(parseLine(l)).toBeNull();
  });
});
