import { defineUi } from '@divbelt/plugin-api/ui';
import { AugmentsPage } from './AugmentsPage';
import { AugmentsPanel } from './AugmentsPanel';

export default defineUi({
  id: 'augments',
  panels: { panel: AugmentsPanel },
  pages: { augments: AugmentsPage },
});
