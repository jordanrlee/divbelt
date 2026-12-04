import { defineUi } from '@divbelt/plugin-api/ui';
import { LookupPanel } from './LookupPanel';
import { LootFilterPage } from './LootFilterPage';

export default defineUi({
  id: 'loot-filter',
  panels: { lookup: LookupPanel },
  pages: { editor: LootFilterPage },
});
