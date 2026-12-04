import type { PluginManifest } from '@divbelt/core';

export const STATUS_OPTIONS = [
  { value: 'securable', label: 'Instant buyout' },
  { value: 'online', label: 'Online sellers' },
  { value: 'any', label: 'Any seller' },
] as const;

export const manifest: PluginManifest = {
  id: 'quick-upgrade',
  name: 'Quick upgrade',
  description: 'Hover an item and find better ones on the trade site with weighted stats',
  icon: 'upgrade',
  hotkeys: [{ id: 'find', label: 'Find upgrades for the hovered item', default: 'Alt+U' }],
  pages: [{ id: 'quick-upgrade', title: 'Quick upgrade', icon: 'upgrade', group: 'build' }],
  panels: [
    {
      id: 'picker',
      title: 'Quick upgrade',
      anchor: 'center',
      defaultSize: { width: 760, height: 560 },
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
            label: 'Minimum score',
            hint: "Results must reach this share of your item's weighted sum",
            default: 105,
            min: 50,
            max: 200,
            step: 5,
            unit: '%',
          },
          {
            type: 'boolean',
            key: 'capLevel',
            label: 'Level requirement up to your build',
            hint: 'Uses the character level of the active build',
            default: true,
          },
          {
            type: 'select',
            key: 'status',
            label: 'Sellers',
            default: 'securable',
            options: STATUS_OPTIONS,
          },
        ],
      },
    ],
  },
};
