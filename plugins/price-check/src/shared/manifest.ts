import type { PluginManifest } from '@divbelt/core';

export const manifest: PluginManifest = {
  id: 'price-check',
  name: 'Price check',
  description: 'Hover an item and press the hotkey to see what it is worth',
  icon: 'price',
  hotkeys: [
    { id: 'check', label: 'Price check the hovered item', default: 'Ctrl+D' },
    { id: 'check-advanced', label: 'Price check with full mod details', default: 'Ctrl+Alt+D' },
  ],
  pages: [{ id: 'prices', title: 'Prices', icon: 'price', group: 'trade' }],
  panels: [
    {
      id: 'result',
      title: 'Price check',
      anchor: 'right',
      defaultSize: { width: 440, height: 600 },
      interactive: true,
      transient: true,
      resizable: true,
    },
  ],
  settings: {
    sections: [
      {
        id: 'search',
        title: 'Search',
        fields: [
          {
            type: 'number',
            key: 'minPercent',
            label: 'Stat minimum',
            hint: 'Searches for items with at least this share of each rolled value',
            default: 90,
            min: 50,
            max: 100,
            step: 5,
            unit: '%',
          },
          { type: 'boolean', key: 'includeImplicits', label: 'Search implicit mods', default: true },
          { type: 'boolean', key: 'onlineOnly', label: 'Only sellers who are online', default: true },
          {
            type: 'number',
            key: 'itemLevelSlack',
            label: 'Item level range',
            hint: 'Matches items this many levels below yours; 0 leaves item level open',
            default: 0,
            min: 0,
            max: 20,
            step: 1,
          },
          {
            type: 'number',
            key: 'listings',
            label: 'Listings to show',
            default: 20,
            min: 10,
            max: 40,
            step: 10,
          },
        ],
      },
    ],
  },
};
