import { defineUi } from '@divbelt/plugin-api/ui';
import { ImportPage } from './ImportPage';

export default defineUi({
  id: 'build-import',
  panels: {},
  pages: { import: ImportPage },
});
