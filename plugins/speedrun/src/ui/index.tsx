import { defineUi } from '@divbelt/plugin-api/ui';
import { SpeedrunPage } from './SpeedrunPage';
import { SpeedrunPanel } from './SpeedrunPanel';

export default defineUi({
  id: 'speedrun',
  panels: { panel: SpeedrunPanel },
  pages: { speedrun: SpeedrunPage },
});
