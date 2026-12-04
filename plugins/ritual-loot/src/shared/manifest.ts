import type { PluginManifest } from '@divbelt/core';
import { DEFAULT_SETTINGS, HIGHLIGHTS, RESULTS } from './types';

export const manifest: PluginManifest = {
  id: 'ritual-loot',
  name: 'Ritual loot',
  description: 'Reads the ritual reward window, names the rewards and lights up the valuable ones',
  icon: 'stash',
  hotkeys: [{ id: 'scan', label: 'Scan the ritual rewards', default: 'F5' }],
  panels: [
    {
      id: RESULTS,
      title: 'Ritual rewards',
      anchor: 'right',
      defaultSize: { width: 400, height: 600 },
      interactive: true,
      transient: true,
      resizable: true,
    },
    {
      id: HIGHLIGHTS,
      title: 'Ritual highlights',
      anchor: 'top-left',
      defaultSize: { width: 4096, height: 4096 },
      interactive: false,
      bare: true,
    },
  ],
  pages: [{ id: 'ritual-loot', title: 'Ritual loot', icon: 'stash', group: 'league' }],
  settings: {
    sections: [
      {
        id: 'highlights',
        title: 'Highlights',
        fields: [
          {
            type: 'boolean',
            key: 'highlights',
            label: 'Light up valuable rewards',
            hint: 'Draws a frame over each reward worth more than the threshold',
            default: DEFAULT_SETTINGS.highlights,
          },
          {
            type: 'number',
            key: 'threshold',
            label: 'Light up from',
            hint: 'Rewards worth a divine orb or more get the stronger color',
            default: DEFAULT_SETTINGS.threshold,
            min: 1,
            max: 1000,
            step: 1,
            unit: 'ex',
          },
        ],
      },
      {
        id: 'results',
        title: 'Results',
        fields: [
          {
            type: 'boolean',
            key: 'showUncertain',
            label: 'List uncertain matches',
            hint: 'Off lists only the rewards the tool is sure about',
            default: DEFAULT_SETTINGS.showUncertain,
          },
          {
            type: 'boolean',
            key: 'debugOverlay',
            label: 'Show the detected grid over the game',
            hint: 'For checking the grid position; draws every cell and found reward',
            default: DEFAULT_SETTINGS.debugOverlay,
          },
        ],
      },
    ],
  },
};
