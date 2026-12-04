import type { KvStore } from '@divbelt/storage';
import { toggleLine } from '../shared/checklist';
import { BODY_MAX, TITLE_MAX, type Note, type NotePatch } from '../shared/types';

const NOTES_KEY = 'notes';
const NEXT_KEY = 'nextId';
const ACTIVE_KEY = 'activeId';

type Stored = Omit<Note, 'sort'>;

const clean = (s: string, max: number) => s.replace(/\r\n/g, '\n').slice(0, max);

const valid = (n: unknown): n is Stored => {
  const r = n as Partial<Stored> | null;
  return (
    !!r &&
    Number.isInteger(r.id) &&
    typeof r.title === 'string' &&
    typeof r.body === 'string' &&
    typeof r.updatedAt === 'number'
  );
};

/** The notes in the plugin's key/value store, kept in list order; backups and tool reset cover them. */
export class NotesStore {
  constructor(
    private readonly kv: KvStore,
    private readonly now: () => number = Date.now,
  ) {}

  private read(): Stored[] {
    const raw = this.kv.get<unknown>(NOTES_KEY, []);
    return Array.isArray(raw) ? raw.filter(valid) : [];
  }

  private write(notes: Stored[]): void {
    this.kv.set(NOTES_KEY, notes);
  }

  list(): Note[] {
    return this.read().map((n, sort) => ({ ...n, sort }));
  }

  get(id: number): Note | null {
    return this.list().find((n) => n.id === id) ?? null;
  }

  create(title: string, body = ''): Note {
    const notes = this.read();
    const top = notes.reduce((m, n) => Math.max(m, n.id), 0);
    const id = Math.max(this.kv.get<number>(NEXT_KEY, 1), top + 1);
    this.kv.set(NEXT_KEY, id + 1);
    const note: Stored = {
      id,
      title: clean(title, TITLE_MAX),
      body: clean(body, BODY_MAX),
      updatedAt: this.now(),
    };
    this.write([...notes, note]);
    return { ...note, sort: notes.length };
  }

  update(id: number, patch: NotePatch): Note | null {
    const notes = this.read();
    const i = notes.findIndex((n) => n.id === id);
    const cur = notes[i];
    if (!cur) return null;
    const next: Stored = {
      id,
      title: patch.title !== undefined ? clean(patch.title, TITLE_MAX) : cur.title,
      body: patch.body !== undefined ? clean(patch.body, BODY_MAX) : cur.body,
      updatedAt: this.now(),
    };
    notes[i] = next;
    this.write(notes);
    return { ...next, sort: i };
  }

  /** Flips the checkbox on one line of a note; false when the note or checkbox is gone. */
  toggle(id: number, line: number): boolean {
    const cur = this.get(id);
    if (!cur) return false;
    const body = toggleLine(cur.body, line);
    if (body === cur.body) return false;
    this.update(id, { body });
    return true;
  }

  remove(id: number): boolean {
    const notes = this.read();
    const rest = notes.filter((n) => n.id !== id);
    if (rest.length === notes.length) return false;
    this.write(rest);
    return true;
  }

  /** Swaps a note with its neighbour above (-1) or below (1); false at either end. */
  move(id: number, delta: -1 | 1): boolean {
    const notes = this.read();
    const i = notes.findIndex((n) => n.id === id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= notes.length) return false;
    [notes[i], notes[j]] = [notes[j]!, notes[i]!];
    this.write(notes);
    return true;
  }

  /** The note id the overlay was set to show, which may no longer exist. */
  chosen(): number | null {
    const id = this.kv.get<unknown>(ACTIVE_KEY, null);
    return Number.isInteger(id) ? (id as number) : null;
  }

  choose(id: number | null): void {
    this.kv.set(ACTIVE_KEY, id);
  }
}
