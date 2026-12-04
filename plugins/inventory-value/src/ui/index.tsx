import { defineUi } from '@divbelt/plugin-api/ui';
import { InventoryPage } from './InventoryPage';
import { InventoryPanel } from './InventoryPanel';

export default defineUi({
  id: 'inventory-value',
  panels: { panel: InventoryPanel },
  pages: { inventory: InventoryPage },
});
