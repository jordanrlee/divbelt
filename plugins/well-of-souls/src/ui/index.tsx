import { defineUi } from '@divbelt/plugin-api/ui';
import { ResultPanel } from './ResultPanel';
import { WellPage } from './WellPage';

export default defineUi({
  id: 'well-of-souls',
  panels: { panel: ResultPanel },
  pages: { 'well-of-souls': WellPage },
});
