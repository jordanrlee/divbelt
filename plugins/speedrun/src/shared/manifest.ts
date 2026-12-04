import type { PluginManifest } from '@divbelt/core';
import { DEFAULT_SETTINGS } from './types';

export const manifest: PluginManifest = {
  id: 'speedrun',
  name: 'Speedrun timer',
  description: 'A campaign run timer with area splits, personal bests and local history',
  icon: 'timer',
  hotkeys: [
    { id: 'start-pause', label: 'Start, pause or resume the run', default: 'Ctrl+Alt+S' },
    { id: 'split', label: 'Add a split', default: 'Ctrl+Alt+Space' },
    { id: 'reset', label: 'Reset the run', default: 'Ctrl+Alt+R' },
    { id: 'toggle', label: 'Show or hide the timer panel', default: 'Alt+T' },
  ],
  panels: [
    {
      id: 'panel',
      title: 'Speedrun timer',
      anchor: 'top-right',
      defaultSize: { width: 320, height: 260 },
      interactive: false,
    },
  ],
  pages: [{ id: 'speedrun', title: 'Speedrun', icon: 'timer', group: 'league' }],
  settings: {
    sections: [
      {
        id: 'run',
        title: 'Run',
        fields: [
          {
            type: 'boolean',
            key: 'autoStart',
            label: 'Start in the first campaign zone',
            hint: 'Starts the timer when a character enters The Riverbank',
            default: DEFAULT_SETTINGS.autoStart,
          },
          {
            type: 'boolean',
            key: 'levelSplits',
            label: 'Split on level-up',
            hint: 'Adds a split the first time the character reaches each level',
            default: DEFAULT_SETTINGS.levelSplits,
          },
        ],
      },
      {
        id: 'overlay',
        title: 'Overlay panel',
        fields: [
          {
            type: 'number',
            key: 'panelSplits',
            label: 'Splits shown',
            default: DEFAULT_SETTINGS.panelSplits,
            min: 1,
            max: 6,
            step: 1,
          },
        ],
      },
    ],
  },
};
