import type { PluginManifest } from '@divbelt/core';
import { DEFAULT_SETTINGS } from './types';

export const manifest: PluginManifest = {
  id: 'pob',
  name: 'Path of Building',
  description:
    'Import Path of Building codes and links, keep builds and calculate them live with Path of Building',
  icon: 'build',
  hotkeys: [{ id: 'toggle', label: 'Show or hide the active build panel', default: 'Alt+P' }],
  panels: [
    {
      id: 'panel',
      title: 'Active build',
      anchor: 'right',
      defaultSize: { width: 300, height: 352 },
      interactive: false,
    },
  ],
  pages: [{ id: 'pob', title: 'Path of Building', icon: 'build', group: 'build' }],
  settings: {
    sections: [
      {
        id: 'calc',
        title: 'Live calculation',
        fields: [
          {
            type: 'path',
            key: 'pobPath',
            label: 'Path of Building PoE2 folder',
            hint: 'Empty finds the installed Path of Building PoE2',
            default: DEFAULT_SETTINGS.pobPath,
          },
          {
            type: 'boolean',
            key: 'auto',
            label: 'Recalculate on every change',
            hint: 'Off waits for the recalculate button',
            default: DEFAULT_SETTINGS.auto,
          },
          {
            type: 'number',
            key: 'timeout',
            label: 'Time limit',
            hint: 'A recalculation that takes longer stops',
            default: DEFAULT_SETTINGS.timeout,
            min: 10,
            max: 300,
            step: 10,
            unit: 's',
          },
        ],
      },
    ],
  },
};
