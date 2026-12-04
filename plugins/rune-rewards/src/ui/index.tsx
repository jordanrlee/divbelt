import { defineUi } from '@divbelt/plugin-api/ui';
import { RegionPanel } from './RegionPanel';
import { RewardsPanel } from './RewardsPanel';
import { RunePage } from './RunePage';

export default defineUi({
  id: 'rune-rewards',
  panels: { rewards: RewardsPanel, region: RegionPanel },
  pages: { 'rune-rewards': RunePage },
});
