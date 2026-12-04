export interface Note {
  id: number;
  title: string;
  body: string;
  sort: number;
  updatedAt: number;
}

/** Everything the Notes page shows. */
export interface NotesState {
  notes: Note[];
  /** The note the overlay panel shows; null when there are no notes. */
  activeId: number | null;
}

export interface NotePatch {
  title?: string;
  body?: string;
}

export type DockSide = 'left' | 'right';

export const TITLE_MAX = 80;
export const BODY_MAX = 20000;
export const UNTITLED = 'Untitled note';

/** The id the overlay shows: the chosen note if it still exists, else the first one. */
export function resolveActive(notes: readonly Note[], id: number | null): number | null {
  if (id !== null && notes.some((n) => n.id === id)) return id;
  return notes[0]?.id ?? null;
}

/** The note after the given one in list order, wrapping to the first. */
export function nextNoteId(notes: readonly Note[], id: number | null): number | null {
  if (notes.length === 0) return null;
  const i = notes.findIndex((n) => n.id === id);
  return notes[(i + 1) % notes.length]!.id;
}

/** The title to show for a note; blank titles read as a placeholder. */
export const displayTitle = (n: Pick<Note, 'title'>): string => n.title.trim() || UNTITLED;
