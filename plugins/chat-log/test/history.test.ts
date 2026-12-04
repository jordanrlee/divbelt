import { describe, expect, it } from 'vitest';
import { openDb } from '@divbelt/storage';
import { ChatHistory, MIGRATIONS, type NewMessage } from '../src/main/history';

function history() {
  const db = openDb(':memory:');
  db.migrate(MIGRATIONS);
  return new ChatHistory(db);
}

let at = 1_000;
const msg = (over: Partial<NewMessage> = {}): NewMessage => ({
  at: at++,
  channel: 'whisper',
  direction: 'in',
  name: 'Buyer',
  guild: null,
  text: 'hi',
  ...over,
});

describe('ChatHistory', () => {
  it('groups whispers by partner, ignoring case, and other lines by channel', () => {
    const h = history();
    h.add(msg({ text: 'first' }), 100);
    h.add(msg({ name: 'buyer', direction: 'out', text: 'reply' }), 100);
    h.add(msg({ channel: 'party', name: 'Mate', text: 'go' }), 100);
    h.add(msg({ channel: 'party', name: 'Other', text: 'wait' }), 100);
    h.add(msg({ name: 'Raider', text: 'carry?' }), 100);
    const c = h.conversations();
    expect(c.map((x) => [x.key, x.title, x.count])).toEqual([
      ['whisper:raider', 'Raider', 1],
      ['party', 'Party', 2],
      ['whisper:buyer', 'buyer', 2],
    ]);
    expect(c[1]!.last).toMatchObject({ name: 'Other', text: 'wait' });
    expect(h.messages('whisper:buyer').map((m) => m.text)).toEqual(['first', 'reply']);
  });

  it('counts unread incoming lines and marks them read', () => {
    const h = history();
    h.add(msg(), 100);
    h.add(msg({ channel: 'party', name: 'Mate' }), 100);
    h.add(msg({ channel: 'party', name: 'Mate' }), 100);
    expect(h.unread()).toBe(3);
    expect(h.conversations().find((c) => c.key === 'party')!.unread).toBe(2);
    expect(h.markRead('party')).toBe(2);
    expect(h.unread()).toBe(1);
    expect(h.markRead(null)).toBe(1);
    expect(h.unread()).toBe(0);
  });

  it('treats a sent whisper as read and as having read the conversation', () => {
    const h = history();
    h.add(msg({ text: 'want this?' }), 100);
    const sent = h.add(msg({ direction: 'out', text: 'sure' }), 100);
    expect(sent.read).toBe(true);
    expect(h.conversations()[0]!.unread).toBe(0);
  });

  it('keeps only the newest lines up to the limit', () => {
    const h = history();
    for (let i = 0; i < 12; i++) h.add(msg({ text: `m${i}` }), 10);
    expect(h.count()).toBe(10);
    expect(h.messages('whisper:buyer').map((m) => m.text)[0]).toBe('m2');
    h.trim(3);
    expect(h.messages('whisper:buyer').map((m) => m.text)).toEqual(['m9', 'm10', 'm11']);
  });

  it('filters by channel and by text or name, with LIKE characters taken literally', () => {
    const h = history();
    h.add(msg({ text: 'wts boss kill' }), 100);
    h.add(msg({ channel: 'party', name: 'Mate', text: '100% ready' }), 100);
    h.add(msg({ channel: 'guild', name: 'Boss_Lady', text: 'hello' }), 100);
    h.add(msg({ channel: 'guild', name: 'Other', text: 'later' }), 100);
    expect(h.conversations({ channel: 'all', query: 'BOSS' }).map((c) => c.key)).toEqual([
      'guild',
      'whisper:buyer',
    ]);
    // the guild conversation shows its last matching line, not its newest
    expect(h.conversations({ channel: 'guild', query: 'boss' })[0]!.last.name).toBe('Boss_Lady');
    expect(h.conversations({ channel: 'all', query: '%' }).map((c) => c.key)).toEqual(['party']);
    expect(h.conversations({ channel: 'all', query: '_' }).map((c) => c.key)).toEqual(['guild']);
    expect(h.conversations({ channel: 'party', query: '' }).map((c) => c.key)).toEqual(['party']);
    expect(h.messages('guild', 'other').map((m) => m.text)).toEqual(['later']);
  });

  it('knows the last whisper partner and clears everything', () => {
    const h = history();
    expect(h.lastWhisperPartner()).toBeNull();
    h.add(msg({ name: 'First' }), 100);
    h.add(msg({ name: 'Second', direction: 'out' }), 100);
    h.add(msg({ channel: 'party', name: 'Mate' }), 100);
    expect(h.lastWhisperPartner()).toBe('Second');
    expect(h.clear()).toBe(3);
    expect(h.conversations()).toEqual([]);
  });
});
