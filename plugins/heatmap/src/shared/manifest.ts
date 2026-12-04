import type { PluginManifest } from '@divbelt/core';

export const manifest: PluginManifest = {
  id: 'heatmap',
  name: 'Heatmap',
  description: 'Open the poe.ninja passive tree heatmap of a class in your browser',
  icon: 'heat',
  hotkeys: [{ id: 'panel', label: 'Show or hide the heatmap picker', default: null }],
  panels: [
    {
      id: 'picker',
      title: 'Heatmap',
      anchor: 'center',
      defaultSize: { width: 400, height: 344 },
      interactive: true,
      transient: true,
    },
  ],
  pages: [{ id: 'heatmap', title: 'Heatmap', icon: 'heat', group: 'league' }],
};
