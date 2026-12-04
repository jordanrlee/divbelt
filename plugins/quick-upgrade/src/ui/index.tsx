import { defineUi } from '@divbelt/plugin-api/ui';
import { QuickUpgradePage } from './QuickUpgradePage';
import { UpgradePanel } from './UpgradePanel';

export default defineUi({
  id: 'quick-upgrade',
  panels: { picker: UpgradePanel },
  pages: { 'quick-upgrade': QuickUpgradePage },
});
