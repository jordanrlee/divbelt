import type { PluginManifest } from '@divbelt/core';
import { DEFAULT_SETTINGS } from './types';
import { SORT_OPTIONS } from './view';

export const manifest: PluginManifest = {
  id: 'augments',
  name: 'Augments',
  description:
    'Plan the runes, soul cores and idols for the sockets of an item and compare their stats and prices',
  icon: 'gem',
  hotkeys: [
    { id: 'toggle', label: 'Show or hide the augments panel', default: 'Alt+A' },
    { id: 'capture', label: 'Plan augments for the hovered item', default: 'Ctrl+Shift+A' },
  ],
  panels: [
    {
      id: 'panel',
      title: 'Augments',
      anchor: 'right',
      defaultSize: { width: 420, height: 640 },
      interactive: true,
      transient: false,
      resizable: true,
      takesFocus: true,
    },
  ],
  pages: [{ id: 'augments', title: 'Augments', icon: 'gem', group: 'crafting' }],
  settings: {
    sections: [
      {
        id: 'list',
        title: 'Augment list',
        fields: [
          {
            type: 'boolean',
            key: 'showBonded',
            label: 'Show bonded effects',
            hint: 'Lists the bonded lines under each augment and lets the stat filter find them',
            default: DEFAULT_SETTINGS.showBonded,
          },
          {
            type: 'select',
            key: 'sort',
            label: 'List order',
            hint: 'The order of the augment list when no stat is picked',
            default: DEFAULT_SETTINGS.sort,
            options: SORT_OPTIONS,
          },
          {
            type: 'number',
            key: 'maxLevel',
            label: 'Highest augment level',
            hint: 'Hides augments that need a higher character level',
            default: DEFAULT_SETTINGS.maxLevel,
            min: 1,
            max: 100,
          },
        ],
      },
    ],
  },
};
