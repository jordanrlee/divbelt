import type { PluginManifest } from '@divbelt/core';

export const manifest: PluginManifest = {
  id: 'trade-links',
  name: 'Trade links',
  description: 'Save trade searches in folders and open them in one click',
  icon: 'link',
  hotkeys: [
    { id: 'save-item', label: 'Save a trade link for the hovered item', default: 'Ctrl+Shift+L' },
    { id: 'favorites', label: 'Show or hide favorite trade links', default: 'Alt+L' },
  ],
  panels: [
    {
      id: 'saved',
      title: 'Save trade link',
      anchor: 'right',
      defaultSize: { width: 440, height: 560 },
      interactive: true,
      transient: true,
      resizable: true,
      takesFocus: true,
    },
    {
      id: 'favorites',
      title: 'Favorite trade links',
      anchor: 'right',
      defaultSize: { width: 360, height: 480 },
      interactive: true,
      transient: true,
      resizable: true,
    },
  ],
  pages: [{ id: 'links', title: 'Trade links', icon: 'link', group: 'trade' }],
  settings: {
    sections: [
      {
        id: 'search',
        title: 'Searches from items',
        fields: [
          {
            type: 'number',
            key: 'minPercent',
            label: 'Stat minimum',
            hint: 'Each stat starts at this share of the rolled value',
            default: 90,
            min: 50,
            max: 100,
            step: 5,
            unit: '%',
          },
          { type: 'boolean', key: 'includeImplicits', label: 'Search implicit mods', default: true },
          { type: 'boolean', key: 'onlineOnly', label: 'Only sellers who are online', default: true },
        ],
      },
    ],
  },
};
