import { defineUi } from '@divbelt/plugin-api/ui';
import { GridPanel } from './GridPanel';
import { StashPage } from './StashPage';

export default defineUi({
  id: 'stash-overlay',
  panels: { grid: GridPanel },
  pages: { 'stash-overlay': StashPage },
});
