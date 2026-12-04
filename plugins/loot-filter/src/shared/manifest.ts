import type { PluginManifest } from '@divbelt/core';
import { DEFAULT_SETTINGS } from './types';

export const manifest: PluginManifest = {
  id: 'loot-filter',
  name: 'Loot filter',
  description: 'Edit filter styles and ranges, override single bases and retier bases from prices',
  icon: 'filter',
  hotkeys: [{ id: 'lookup', label: 'Show the filter rule of the hovered item', default: 'Ctrl+Shift+F' }],
  panels: [
    {
      id: 'lookup',
      title: 'Filter rule',
      anchor: 'right',
      defaultSize: { width: 380, height: 320 },
      interactive: true,
      transient: true,
    },
  ],
  pages: [{ id: 'editor', title: 'Loot filter', icon: 'filter', group: 'stash' }],
  settings: {
    sections: [
      {
        id: 'files',
        title: 'Files',
        fields: [
          {
            type: 'path',
            key: 'folder',
            label: 'Filter folder',
            hint: "Leave empty to use the game's folder in Documents",
            default: DEFAULT_SETTINGS.folder,
            placeholder: 'Documents/My Games/Path of Exile 2',
          },
        ],
      },
      {
        id: 'tiers',
        title: 'Automatic tiers',
        fields: [
          {
            type: 'select',
            key: 'currency',
            label: 'Price currency',
            hint: 'The currency new tier thresholds use',
            default: DEFAULT_SETTINGS.currency,
            options: [
              { value: 'divine', label: 'Divine orbs' },
              { value: 'exalted', label: 'Exalted orbs' },
              { value: 'chaos', label: 'Chaos orbs' },
            ],
          },
        ],
      },
    ],
  },
};
