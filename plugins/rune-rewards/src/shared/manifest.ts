import type { PluginManifest } from '@divbelt/core';
import { DEFAULT_SETTINGS, LAYOUT_OPTIONS, REGION_PANEL, REWARDS_PANEL } from './types';

export const manifest: PluginManifest = {
  id: 'rune-rewards',
  name: 'Rune rewards',
  description: 'Reads the rune reward panel and ranks the rewards by price',
  icon: 'gem',
  hotkeys: [{ id: 'scan', label: 'Read and price the rune rewards', default: 'F6', gameOnly: true }],
  panels: [
    {
      id: REWARDS_PANEL,
      title: 'Rune rewards',
      anchor: 'top-left',
      defaultSize: { width: 4096, height: 4096 },
      interactive: false,
      transient: true,
      bare: true,
    },
    {
      id: REGION_PANEL,
      title: 'Rune reward region',
      anchor: 'top-left',
      defaultSize: { width: 4096, height: 4096 },
      interactive: false,
      bare: true,
    },
  ],
  pages: [{ id: 'rune-rewards', title: 'Rune rewards', icon: 'gem', group: 'league' }],
  settings: {
    sections: [
      {
        id: 'reading',
        title: 'Reading',
        fields: [
          {
            type: 'select',
            key: 'layout',
            label: 'Game UI',
            hint: 'Where the reward panel sits when you have not fitted the region',
            default: DEFAULT_SETTINGS.layout,
            options: LAYOUT_OPTIONS,
          },
          {
            type: 'boolean',
            key: 'contrast',
            label: 'Boost contrast',
            hint: 'Turns the crop gray and stretches it to full contrast before reading',
            default: DEFAULT_SETTINGS.contrast,
          },
          {
            type: 'number',
            key: 'ocrScale',
            label: 'Enlarge before reading',
            hint: 'Larger helps small text but reads slower',
            default: DEFAULT_SETTINGS.ocrScale,
            min: 1,
            max: 4,
            step: 1,
            unit: 'x',
          },
        ],
      },
      {
        id: 'display',
        title: 'Display',
        fields: [
          {
            type: 'boolean',
            key: 'showList',
            label: 'Show the ranked list',
            hint: 'Off shows only the prices next to the rows',
            default: DEFAULT_SETTINGS.showList,
          },
          {
            type: 'number',
            key: 'hideAfter',
            label: 'Hide the prices after',
            hint: '0 keeps them until you close them',
            default: DEFAULT_SETTINGS.hideAfter,
            min: 0,
            max: 300,
            step: 5,
            unit: 's',
          },
        ],
      },
    ],
  },
};
