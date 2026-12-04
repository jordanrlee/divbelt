import { defineUi } from '@divbelt/plugin-api/ui';
import { CraftsPage } from './CraftsPage';
import { ReplayPanel } from './ReplayPanel';

export default defineUi({
  id: 'community-crafts',
  panels: { replay: ReplayPanel },
  pages: { crafts: CraftsPage },
});
