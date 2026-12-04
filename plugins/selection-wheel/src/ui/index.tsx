import { defineUi } from '@divbelt/plugin-api/ui';
import { PAGE, PANEL_FOCUS, PANEL_QUIET, PLUGIN } from '../shared/manifest';
import { WheelPage } from './WheelPage';
import { WheelPanel } from './WheelPanel';

export default defineUi({
  id: PLUGIN,
  panels: { [PANEL_FOCUS]: WheelPanel, [PANEL_QUIET]: WheelPanel },
  pages: { [PAGE]: WheelPage },
});
