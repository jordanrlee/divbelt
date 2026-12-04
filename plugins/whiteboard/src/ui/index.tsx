import { defineUi } from '@divbelt/plugin-api/ui';
import { BoardPanel } from './BoardPanel';
import { BoardsPage } from './BoardsPage';

export default defineUi({ id: 'whiteboard', panels: { board: BoardPanel }, pages: { boards: BoardsPage } });
