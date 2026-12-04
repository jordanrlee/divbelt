import { defineUi } from '@divbelt/plugin-api/ui';
import { InfoPage } from './InfoPage';
import { InfoPanel, PinnedPanel } from './InfoPanel';

export default defineUi({
  id: 'item-info',
  panels: { info: InfoPanel, pinned: PinnedPanel },
  pages: { lookup: InfoPage },
});
