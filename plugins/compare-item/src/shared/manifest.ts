import type { PluginManifest } from '@divbelt/core';

export const PLUGIN = 'compare-item';

export const manifest: PluginManifest = {
  id: PLUGIN,
  name: 'Compare item',
  description: 'Hover an item and press the hotkey to compare it with the item you wear in that slot',
  icon: 'compare',
  hotkeys: [
    { id: 'compare', label: 'Compare the hovered item', default: 'Ctrl+Shift+C' },
    { id: 'save-worn', label: 'Save the hovered item as worn', default: 'Ctrl+Shift+E' },
  ],
  panels: [
    {
      id: 'compare',
      title: 'Compare item',
      anchor: 'right',
      defaultSize: { width: 560, height: 640 },
      interactive: true,
      transient: true,
      resizable: true,
    },
  ],
  pages: [{ id: 'worn', title: 'Compare item', icon: 'compare', group: 'build' }],
  settings: {
    sections: [
      {
        id: 'base',
        title: 'Comparison',
        fields: [
          {
            type: 'select',
            key: 'comparisonBase',
            label: 'Compare with',
            hint: 'The active build falls back to saved items when no build is active',
            default: 'build',
            options: [
              { value: 'build', label: 'Active build' },
              { value: 'saved', label: 'Saved worn items' },
            ],
          },
        ],
      },
      {
        id: 'sections',
        title: 'Sections',
        fields: [
          {
            type: 'boolean',
            key: 'showDefences',
            label: 'Show defences',
            hint: 'Armour, evasion, energy shield, block and spirit',
            default: true,
          },
          {
            type: 'boolean',
            key: 'showWeapon',
            label: 'Show weapon damage',
            hint: 'Damage per second, attack speed and critical hit chance of two weapons',
            default: true,
          },
          {
            type: 'boolean',
            key: 'showRequirements',
            label: 'Show requirements',
            hint: 'Level and attributes the item needs',
            default: true,
          },
          {
            type: 'boolean',
            key: 'showMods',
            label: 'Show mods',
            hint: 'Every stat of the implicit, explicit, rune and enchant lines',
            default: true,
          },
        ],
      },
    ],
  },
};
