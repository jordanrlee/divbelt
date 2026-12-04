import type { PluginManifest } from '@divbelt/core';

export const manifest: PluginManifest = {
  id: 'item-info',
  name: 'Item info',
  description: 'Hover an item and press the hotkey to see its base, mod tiers and rolls',
  icon: 'info',
  hotkeys: [{ id: 'show', label: 'Show item info for the hovered item', default: 'Ctrl+Shift+D' }],
  panels: [
    {
      id: 'info',
      title: 'Item info',
      anchor: 'right',
      defaultSize: { width: 440, height: 640 },
      interactive: true,
      transient: true,
      resizable: true,
    },
    {
      id: 'pinned',
      title: 'Pinned item info',
      anchor: 'left',
      defaultSize: { width: 440, height: 640 },
      interactive: true,
      transient: false,
      resizable: true,
      framed: true,
    },
  ],
  pages: [{ id: 'lookup', title: 'Item info', icon: 'info', group: 'trade' }],
  settings: {
    sections: [
      {
        id: 'display',
        title: 'Display',
        fields: [
          {
            type: 'boolean',
            key: 'showBaseFacts',
            label: 'Show base facts',
            hint: 'Item class, requirements, drop level, base properties and implicit mods',
            default: true,
          },
          {
            type: 'boolean',
            key: 'showTierTables',
            label: 'Show tier tables',
            hint: 'The other tiers of the selected mod that can roll on this base',
            default: true,
          },
          {
            type: 'boolean',
            key: 'showRollShare',
            label: 'Show roll quality',
            hint: 'How far into its roll range each mod value landed',
            default: true,
          },
        ],
      },
    ],
  },
};
