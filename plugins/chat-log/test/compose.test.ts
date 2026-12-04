import { describe, expect, it } from 'vitest';
import {
  cleanText,
  command,
  conversationKey,
  conversationTitle,
  customText,
  formatTime,
  prefixed,
  replyTo,
} from '../src/shared/compose';
import {
  cleanCustom,
  cleanQuickReplies,
  defaultPresets,
  freeSlot,
  SLOT_COUNT,
  TEXT_MAX,
  usableReplies,
} from '../src/shared/presets';
import type { CustomMessage } from '../src/shared/types';

describe('compose', () => {
  it('prefixes each channel the way the game reads it', () => {
    expect(prefixed('whisper', 'hi', 'Buyer_One')).toBe('@Buyer_One hi');
    expect(prefixed('party', 'go')).toBe('%go');
    expect(prefixed('guild', 'gg')).toBe('&gg');
    expect(prefixed('global', 'hello')).toBe('#hello');
    expect(prefixed('trade', 'WTS')).toBe('$WTS');
    expect(prefixed('local', 'hi')).toBe('hi');
  });

  it('leaves only the prefix for an empty reply, ready to type after', () => {
    expect(prefixed('whisper', '', 'Buyer_One')).toBe('@Buyer_One ');
    expect(prefixed('party', '   ')).toBe('%');
  });

  it('folds line breaks so one paste is one chat line', () => {
    expect(cleanText('  one\nmoment \t please ')).toBe('one moment please');
    expect(prefixed('party', 'wait\r\nhere')).toBe('%wait here');
  });

  it('replies in the channel of the message', () => {
    expect(replyTo({ channel: 'whisper', name: 'Raider' }, 'Sold, sorry')).toBe('@Raider Sold, sorry');
    expect(replyTo({ channel: 'party', name: 'Mate' }, 'ok')).toBe('%ok');
    expect(replyTo({ channel: 'guild', name: 'Guildie' })).toBe('&');
  });

  it('writes party commands for a player', () => {
    expect(command('invite', 'Raider')).toBe('/invite Raider');
    expect(command('kick', 'Raider')).toBe('/kick Raider');
    expect(command('tradewith', 'Raider')).toBe('/tradewith Raider');
  });

  it('groups whispers by partner and other lines by channel', () => {
    expect(conversationKey('whisper', 'Buyer_One')).toBe('whisper:buyer_one');
    expect(conversationKey('party', 'Mate')).toBe('party');
    expect(conversationTitle('whisper', 'Buyer_One')).toBe('Buyer_One');
    expect(conversationTitle('guild', 'Mate')).toBe('Guild');
  });

  it('copies a custom message to its target', () => {
    expect(customText({ text: 'Wait until I say', target: 'party' }, null)).toEqual({
      ok: true,
      text: '%Wait until I say',
    });
    expect(customText({ text: 'On my way', target: 'whisper-last' }, 'Raider')).toEqual({
      ok: true,
      text: '@Raider On my way',
    });
    expect(customText({ text: 'On my way', target: 'whisper-last' }, null)).toEqual({
      ok: false,
      text: 'No whisper yet to reply to',
    });
    expect(customText({ text: 'gg', target: 'guild' }, null).text).toBe('&gg');
    expect(customText({ text: 'hi all', target: 'local' }, null).text).toBe('hi all');
  });

  it('shows the time for today and the date for another day', () => {
    const now = new Date(2026, 11, 2, 18, 0, 0).getTime();
    expect(formatTime(new Date(2026, 11, 2, 9, 5).getTime(), now)).toBe('09:05');
    expect(formatTime(new Date(2026, 10, 30, 23, 59).getTime(), now)).toBe('Nov 30 23:59');
  });
});

describe('presets', () => {
  it('ships the carry messages and quick replies as defaults', () => {
    const p = defaultPresets();
    expect(p.custom.map((m) => [m.text, m.target, m.slot])).toEqual([
      ['Wait until I say', 'party', 1],
      ['Everybody zone in', 'party', 2],
      ["Zone in but don't move", 'party', 3],
    ]);
    expect(p.quickReplies).toEqual(['One moment', 'Sold, sorry', 'Invite sent']);
    // a fresh copy each time, so edits never change the defaults
    p.custom[0]!.text = 'changed';
    expect(defaultPresets().custom[0]!.text).toBe('Wait until I say');
  });

  it('drops malformed custom messages, repeated ids and repeated slots', () => {
    const raw = [
      { id: 1, text: 'a', target: 'party', slot: 1 },
      { id: 1, text: 'dup id', target: 'party', slot: 2 },
      { id: 2, text: 'dup slot', target: 'party', slot: 1 },
      { id: 3, text: 'bad target', target: 'global', slot: 3 },
      { id: 4, text: 'bad slot', target: 'party', slot: SLOT_COUNT + 1 },
      { id: 5, text: 'x'.repeat(TEXT_MAX + 20), target: 'whisper-last', slot: 5 },
      null,
      'nope',
    ];
    const out = cleanCustom(raw);
    expect(out.map((m) => m.id)).toEqual([1, 5]);
    expect(out[1]!.text).toHaveLength(TEXT_MAX);
    expect(cleanCustom('nope')).toEqual([]);
  });

  it('keeps blank quick replies for editing but offers only usable ones', () => {
    const list = cleanQuickReplies(['One moment', '', 'One  moment', 3, 'Sold']);
    expect(list).toEqual(['One moment', '', 'One moment', 'Sold']);
    expect(usableReplies(list)).toEqual(['One moment', 'Sold']);
    expect(cleanQuickReplies(Array.from({ length: 40 }, (_v, i) => `r${i}`))).toHaveLength(12);
  });

  it('finds the lowest free hotkey slot', () => {
    const m = (slot: number): CustomMessage => ({ id: slot, text: 't', target: 'party', slot });
    expect(freeSlot([m(1), m(3)])).toBe(2);
    expect(freeSlot([])).toBe(1);
    expect(freeSlot(Array.from({ length: SLOT_COUNT }, (_v, i) => m(i + 1)))).toBeNull();
  });
});
