import type { Db, Migration, SqlValue } from '@divbelt/storage';
import { conversationKey, conversationTitle } from '../shared/compose';
import type { Channel, ChatFilter, ChatMessage, Conversation } from '../shared/types';

export const MIGRATIONS: Migration[] = [
  {
    id: 'chat-log/001_messages',
    sql: `CREATE TABLE chat_log_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  at INTEGER NOT NULL,
  channel TEXT NOT NULL,
  direction TEXT NOT NULL,
  name TEXT NOT NULL,
  guild TEXT,
  text TEXT NOT NULL,
  convo TEXT NOT NULL,
  read INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX chat_log_messages_convo ON chat_log_messages (convo, id);`,
  },
];

interface Row {
  id: number;
  at: number;
  channel: string;
  direction: string;
  name: string;
  guild: string | null;
  text: string;
  convo: string;
  read: number;
}

export type NewMessage = Omit<ChatMessage, 'id' | 'read'>;

const toMessage = (r: Row): ChatMessage => ({
  id: Number(r.id),
  at: Number(r.at),
  channel: r.channel as Channel,
  direction: r.direction === 'out' ? 'out' : 'in',
  name: r.name,
  guild: r.guild,
  text: r.text,
  read: Number(r.read) === 1,
});

const like = (q: string) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/** The SQL condition and values of a filter; true matches every row. */
function where(filter: ChatFilter, alias = ''): { sql: string; args: SqlValue[] } {
  const parts: string[] = [];
  const args: SqlValue[] = [];
  if (filter.channel !== 'all') {
    parts.push(`${alias}channel = ?`);
    args.push(filter.channel);
  }
  const q = filter.query.trim();
  if (q) {
    parts.push(`(${alias}text LIKE ? ESCAPE '\\' OR ${alias}name LIKE ? ESCAPE '\\')`);
    args.push(like(q), like(q));
  }
  return { sql: parts.length ? parts.join(' AND ') : '1', args };
}

/** Chat messages in the app database, capped to a number of rows; the oldest go first. */
export class ChatHistory {
  constructor(private readonly db: Db) {}

  /** Stores a message and trims the history to `limit` rows; returns the stored message. */
  add(m: NewMessage, limit: number): ChatMessage {
    const read = m.direction === 'out';
    const convo = conversationKey(m.channel, m.name);
    // a line the player wrote means they saw the conversation
    if (read) this.markRead(convo);
    const r = this.db.run(
      'INSERT INTO chat_log_messages (at, channel, direction, name, guild, text, convo, read) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      m.at,
      m.channel,
      m.direction,
      m.name,
      m.guild,
      m.text,
      convo,
      read ? 1 : 0,
    );
    this.trim(limit);
    return { ...m, id: Number(r.lastInsertRowid), read };
  }

  trim(limit: number): void {
    this.db.run(
      'DELETE FROM chat_log_messages WHERE id <= (SELECT id FROM chat_log_messages ORDER BY id DESC LIMIT 1 OFFSET ?)',
      Math.max(1, Math.floor(limit)),
    );
  }

  /** Conversations with at least one message that matches, newest first, each with its last match. */
  conversations(filter: ChatFilter = { channel: 'all', query: '' }): Conversation[] {
    const w = where(filter, 'm.');
    const rows = this.db.all<Row & { unread: number; total: number }>(
      `SELECT m.*,
        (SELECT COUNT(*) FROM chat_log_messages u WHERE u.convo = m.convo AND u.read = 0) AS unread,
        (SELECT COUNT(*) FROM chat_log_messages c WHERE c.convo = m.convo) AS total
      FROM chat_log_messages m
      WHERE m.id IN (SELECT MAX(id) FROM chat_log_messages m WHERE ${w.sql} GROUP BY convo)
      ORDER BY m.id DESC`,
      ...w.args,
    );
    return rows.map((r) => {
      const last = toMessage(r);
      return {
        key: r.convo,
        channel: last.channel,
        title: conversationTitle(last.channel, last.name),
        last,
        unread: Number(r.unread),
        count: Number(r.total),
      };
    });
  }

  /** The newest messages of a conversation that match the query, oldest first. */
  messages(key: string, query = '', limit = 500): ChatMessage[] {
    const w = where({ channel: 'all', query });
    return this.db
      .all<Row>(
        `SELECT * FROM chat_log_messages WHERE convo = ? AND ${w.sql} ORDER BY id DESC LIMIT ?`,
        key,
        ...w.args,
        Math.max(1, Math.floor(limit)),
      )
      .map(toMessage)
      .reverse();
  }

  /** Marks a conversation read; returns how many messages changed. */
  markRead(key: string | null): number {
    return key === null
      ? this.db.run('UPDATE chat_log_messages SET read = 1 WHERE read = 0').changes
      : this.db.run('UPDATE chat_log_messages SET read = 1 WHERE read = 0 AND convo = ?', key).changes;
  }

  unread(): number {
    return Number(
      this.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM chat_log_messages WHERE read = 0')?.n ?? 0,
    );
  }

  /** The player of the newest whisper, sent or received. */
  lastWhisperPartner(): string | null {
    return (
      this.db.get<{ name: string }>(
        "SELECT name FROM chat_log_messages WHERE channel = 'whisper' ORDER BY id DESC LIMIT 1",
      )?.name ?? null
    );
  }

  clear(): number {
    return this.db.run('DELETE FROM chat_log_messages').changes;
  }

  count(): number {
    return Number(this.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM chat_log_messages')?.n ?? 0);
  }
}
