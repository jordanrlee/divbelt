import { defineUi } from '@divbelt/plugin-api/ui';
import { FlipPage } from './FlipPage';
import { FlipPanel } from './FlipPanel';

export default defineUi({
  id: 'currency-flipping',
  panels: { watchlist: FlipPanel },
  pages: { 'currency-flipping': FlipPage },
});
