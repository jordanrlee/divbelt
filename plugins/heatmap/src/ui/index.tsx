import { defineUi } from '@divbelt/plugin-api/ui';
import { HeatmapPage } from './HeatmapPage';
import { HeatmapPanel } from './HeatmapPanel';

export default defineUi({
  id: 'heatmap',
  panels: { picker: HeatmapPanel },
  pages: { heatmap: HeatmapPage },
});
