import type { PluginManifest } from '@divbelt/core';
import { DEFAULT_SETTINGS } from './types';

export const manifest: PluginManifest = {
  id: 'stash-overlay',
  name: 'Stash overlay',
  description: 'A grid over the stash tab that shows and lights up cells',
  icon: 'grid',
  hotkeys: [{ id: 'toggle', label: 'Show or hide the stash grid', default: 'Alt+G' }],
  panels: [
    {
      id: 'grid',
      title: 'Stash grid',
      anchor: 'top-left',
      defaultSize: { width: 4096, height: 4096 },
      interactive: false,
      bare: true,
    },
  ],
  pages: [{ id: 'stash-overlay', title: 'Stash overlay', icon: 'grid', group: 'stash' }],
  settings: {
    sections: [
      {
        id: 'grid',
        title: 'Grid',
        fields: [
          {
            type: 'boolean',
            key: 'showLines',
            label: 'Show grid lines',
            hint: 'Off shows only the lit cells',
            default: DEFAULT_SETTINGS.showLines,
          },
          {
            type: 'number',
            key: 'lineStrength',
            label: 'Line strength',
            default: DEFAULT_SETTINGS.lineStrength,
            min: 10,
            max: 100,
            step: 5,
            unit: '%',
          },
        ],
      },
      {
        id: 'highlights',
        title: 'Highlights',
        fields: [
          {
            type: 'number',
            key: 'highlightSeconds',
            label: 'Highlight time',
            hint: '0 keeps lit cells until you clear them',
            default: DEFAULT_SETTINGS.highlightSeconds,
            min: 0,
            max: 300,
            step: 5,
            unit: 's',
          },
          {
            type: 'boolean',
            key: 'openOnHighlight',
            label: 'Show the grid on a highlight',
            hint: 'Opens the grid when cells light up',
            default: DEFAULT_SETTINGS.openOnHighlight,
          },
        ],
      },
    ],
  },
};
