import type { PluginManifest } from '@divbelt/core';
import { DEFAULT_SETTINGS } from './types';

export const manifest: PluginManifest = {
  id: 'instilling',
  name: 'Instilling',
  description: 'Track your distilled emotions and see which amulet instils you can make and what they cost',
  icon: 'calc',
  hotkeys: [{ id: 'toggle', label: 'Show or hide the instilling panel', default: 'Alt+Shift+I' }],
  panels: [
    {
      id: 'panel',
      title: 'Instilling',
      anchor: 'right',
      defaultSize: { width: 380, height: 520 },
      interactive: true,
      transient: false,
      resizable: true,
    },
  ],
  pages: [{ id: 'instilling', title: 'Instilling', icon: 'calc', group: 'crafting' }],
  settings: {
    sections: [
      {
        id: 'recipes',
        title: 'Recipes',
        fields: [
          {
            type: 'boolean',
            key: 'useBench',
            label: 'Count reforging bench upgrades',
            hint: 'Three of one regular emotion make one of the next, so a recipe can still be in reach',
            default: DEFAULT_SETTINGS.useBench,
          },
        ],
      },
    ],
  },
};
