import { defineUi } from '@divbelt/plugin-api/ui';
import { KeyboardPage } from './KeyboardPage';
import { KeyboardPanel } from './KeyboardPanel';

export default defineUi({
  id: 'keyboard-layout',
  panels: { panel: KeyboardPanel },
  pages: { keyboard: KeyboardPage },
});
