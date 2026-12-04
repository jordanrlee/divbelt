import { defineUi } from '@divbelt/plugin-api/ui';
import { AppearancePage } from './AppearancePage';

export default defineUi({
  id: 'appearance',
  pages: { appearance: AppearancePage },
});
