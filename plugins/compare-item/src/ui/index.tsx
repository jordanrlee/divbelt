import { defineUi } from '@divbelt/plugin-api/ui';
import { ComparePanel } from './ComparePanel';
import { WornPage } from './WornPage';

export default defineUi({
  id: 'compare-item',
  panels: { compare: ComparePanel },
  pages: { worn: WornPage },
});
