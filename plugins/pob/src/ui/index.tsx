import { defineUi } from '@divbelt/plugin-api/ui';
import { PobPage } from './PobPage';
import { PobPanel } from './PobPanel';

export default defineUi({
  id: 'pob',
  panels: { panel: PobPanel },
  pages: { pob: PobPage },
});
