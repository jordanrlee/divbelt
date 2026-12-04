import type { PluginManifest } from '@divbelt/core';

export const manifest: PluginManifest = {
  id: 'build-import',
  name: 'Build import',
  description: 'Import a character from your account, from character JSON or from poe.ninja',
  icon: 'import',
  pages: [{ id: 'import', title: 'Build import', icon: 'import', group: 'build' }],
  settings: {
    sections: [
      {
        id: 'ninja',
        title: 'poe.ninja',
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
