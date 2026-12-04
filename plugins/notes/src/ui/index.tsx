import { defineUi } from '@divbelt/plugin-api/ui';
import { NotesPage } from './NotesPage';
import { NotesPanel } from './NotesPanel';

export default defineUi({ id: 'notes', panels: { panel: NotesPanel }, pages: { notes: NotesPage } });
