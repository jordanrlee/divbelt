import type { PluginManifest } from '@divbelt/core';

export const manifest: PluginManifest = {
  id: 'crafting',
  name: 'Crafting',
  description:
    'Simulate currency and omens on an item and see the chance of every outcome before you use them',
  icon: 'craft',
  hotkeys: [{ id: 'odds', label: 'Show crafting odds for the hovered item', default: 'Ctrl+Shift+X' }],
  panels: [
    {
      id: 'odds',
      title: 'Crafting odds',
      anchor: 'right',
      defaultSize: { width: 440, height: 640 },
      interactive: true,
      transient: true,
      resizable: true,
    },
  ],
  pages: [
    { id: 'simulator', title: 'Crafting simulator', icon: 'craft', group: 'crafting' },
    { id: 'calculator', title: 'Crafting calculator', icon: 'calc', group: 'crafting' },
  ],
  settings: {
    sections: [
      {
        id: 'simulator',
        title: 'Simulator',
        fields: [
          {
            type: 'number',
            key: 'itemLevel',
            label: 'Item level for new items',
            hint: 'The item level a new base starts with',
            default: 82,
            min: 1,
            max: 100,
          },
          {
            type: 'boolean',
            key: 'hideBlocked',
            label: 'Hide currency the item cannot use',
            hint: 'Off shows every currency with the reason it does not fit',
            default: false,
          },
        ],
      },
      {
        id: 'calculator',
        title: 'Calculator',
        fields: [
          {
            type: 'number',
            key: 'planRuns',
            label: 'Simulated runs per plan',
            hint: 'More runs give steadier plan results and take longer',
            default: 10000,
            min: 1000,
            max: 50000,
            step: 1000,
          },
        ],
      },
    ],
  },
};
