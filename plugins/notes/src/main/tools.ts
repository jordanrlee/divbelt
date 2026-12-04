import { ToolError, z, type MainContext } from '@divbelt/plugin-api';
import { BODY_MAX, TITLE_MAX, UNTITLED } from '../shared/types';
import type { NotesStore } from './notes-store';

const SYNTAX =
  'Notes use simple markup: "# " headings, "**bold**", "- [ ] " checkboxes, "- " lists, "---" dividers and tables with "|".';

/** Registers the Notes tools; `changed` refreshes the page and the overlay panel. */
export function addNotesTools(ctx: MainContext, notes: NotesStore, changed: () => void): void {
  ctx.tool(
    {
      name: 'list',
      title: 'List notes',
      description: 'Every note with its id, title, length and last change.',
      input: z.object({}),
      access: 'read',
    },
    () =>
      notes.list().map((n) => ({
        id: n.id,
        title: n.title || UNTITLED,
        characters: n.body.length,
        updatedAt: new Date(n.updatedAt).toISOString(),
      })),
  );

  ctx.tool(
    {
      name: 'read',
      title: 'Read a note',
      description: `The title and text of one note. ${SYNTAX}`,
      input: z.object({ id: z.number().int().min(1) }),
      access: 'read',
    },
    ({ id }) => {
      const n = notes.get(id);
      if (!n) throw new ToolError(`There is no note ${id}. notes_list lists them.`);
      return { id: n.id, title: n.title, body: n.body };
    },
  );

  ctx.tool(
    {
      name: 'write',
      title: 'Write a note',
      description: `Makes a new note, or changes one: "replace" sets the text, "append" adds text at the end. Leave out id to make a new note. ${SYNTAX} Titles take up to ${TITLE_MAX} characters, text up to ${BODY_MAX}.`,
      input: z.object({
        id: z.number().int().min(1).optional(),
        title: z.string().max(TITLE_MAX).optional(),
        body: z.string().max(BODY_MAX).default(''),
        mode: z.enum(['replace', 'append']).default('replace'),
      }),
      access: 'change',
    },
    ({ id, title, body, mode }) => {
      if (id === undefined) {
        const n = notes.create(title ?? '', body);
        changed();
        return { id: n.id, message: `Made the note "${n.title || UNTITLED}".` };
      }
      const cur = notes.get(id);
      if (!cur) throw new ToolError(`There is no note ${id}. notes_list lists them.`);
      const next = mode === 'append' && cur.body ? `${cur.body.replace(/\n+$/, '')}\n\n${body}` : body;
      if (next.length > BODY_MAX)
        throw new ToolError(`The note would be longer than ${BODY_MAX} characters.`);
      const n = notes.update(id, { title, body: next })!;
      changed();
      return { id: n.id, message: `Saved the note "${n.title || UNTITLED}".` };
    },
  );
}
