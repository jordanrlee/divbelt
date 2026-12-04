import { defineUi } from '@divbelt/plugin-api/ui';
import { HighlightPanel } from './HighlightPanel';
import { ResultsPanel } from './ResultsPanel';
import { RitualPage } from './RitualPage';

export default defineUi({
  id: 'ritual-loot',
  panels: { results: ResultsPanel, highlights: HighlightPanel },
  pages: { 'ritual-loot': RitualPage },
});
