import { defineUi } from '@divbelt/plugin-api/ui';
import { InstillingPage } from './InstillingPage';
import { InstillingPanel } from './InstillingPanel';

export default defineUi({
  id: 'instilling',
  panels: { panel: InstillingPanel },
  pages: { instilling: InstillingPage },
});
