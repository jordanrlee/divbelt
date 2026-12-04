import type { PluginManifest } from '@divbelt/core';
import { DEFAULT_SETTINGS } from './types';

export const manifest: PluginManifest = {
  id: 'inventory-value',
  name: 'Inventory value',
  description: 'Add the items you carry one press at a time, see their value and track it over time',
  icon: 'savings',
  hotkeys: [
    { id: 'add', label: 'Add the hovered item to the inventory scan', default: 'Ctrl+Shift+V' },
    { id: 'toggle', label: 'Show or hide the inventory value panel', default: 'Alt+V' },
  ],
  panels: [
    {
      id: 'panel',
      title: 'Inventory value',
      anchor: 'left',
      defaultSize: { width: 320, height: 296 },
      interactive: false,
    },
  ],
  pages: [{ id: 'inventory', title: 'Inventory value', icon: 'savings', group: 'trade' }],
  settings: {
    sections: [
      {
        id: 'scan',
        title: 'Scan',
        fields: [
          {
            type: 'boolean',
            key: 'mergeStacks',
            label: 'Merge stacks of the same item',
            hint: 'Adds a second stack of a currency-like item to its row instead of a new row',
            default: DEFAULT_SETTINGS.mergeStacks,
          },
          {
            type: 'boolean',
            key: 'openOnAdd',
            label: 'Show the panel when you add an item',
            default: DEFAULT_SETTINGS.openOnAdd,
          },
        ],
      },
      {
        id: 'overlay',
        title: 'Overlay panel',
        fields: [
          {
            type: 'number',
            key: 'panelItems',
            label: 'Items shown',
            hint: 'The last added items the panel lists',
            default: DEFAULT_SETTINGS.panelItems,
            min: 1,
            max: 8,
            step: 1,
          },
        ],
      },
    ],
  },
};
