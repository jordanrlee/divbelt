import type { PluginManifest } from '@divbelt/core';

export const manifest: PluginManifest = {
  id: 'ascendancy-picker',
  name: 'Ascendancy picker',
  description: 'Pick a class and ascendancy to see its builds, and list the characters of an account',
  icon: 'people',
  hotkeys: [{ id: 'picker', label: 'Show or hide the ascendancy picker', default: 'Shift+K' }],
  panels: [
    {
      id: 'picker',
      title: 'Ascendancy picker',
      anchor: 'center',
      defaultSize: { width: 880, height: 640 },
      interactive: true,
      transient: true,
      resizable: true,
    },
  ],
  pages: [{ id: 'characters', title: 'Characters', icon: 'people', group: 'build' }],
  settings: {
    sections: [
      {
        id: 'account',
        title: 'Character import',
        fields: [
          {
            type: 'string',
            key: 'accountTag',
            label: 'Account tag',
            hint: 'Your account name with its number, such as Name#1234',
            default: '',
            placeholder: 'Name#1234',
            maxLength: 64,
          },
        ],
      },
    ],
  },
};
