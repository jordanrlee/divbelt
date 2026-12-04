import type { PluginManifest } from '@divbelt/core';
import { DEFAULT_SETTINGS } from './types';

export const PANEL = 'panel';

export const manifest: PluginManifest = {
  id: 'economy',
  name: 'Economy',
  description: 'Prices, price history, totals and a currency converter, from poe.ninja',
  icon: 'trend',
  hotkeys: [{ id: 'toggle', label: 'Show or hide the economy panel', default: 'Alt+E' }],
  panels: [
    {
      id: PANEL,
      title: 'Economy',
      anchor: 'right',
      defaultSize: { width: 440, height: 640 },
      interactive: true,
      transient: true,
      resizable: true,
    },
  ],
  pages: [{ id: 'economy', title: 'Economy', icon: 'trend', group: 'trade' }],
  settings: {
    sections: [
      {
        id: 'prices',
        title: 'Prices',
        fields: [
          {
            type: 'select',
            key: 'unit',
            label: 'Show prices in',
            hint: 'Auto shows divine orbs from one divine up and exalted orbs below',
            default: DEFAULT_SETTINGS.unit,
            options: [
              { value: 'app', label: 'Same as the app' },
              { value: 'auto', label: 'Auto' },
              { value: 'divine', label: 'Divine orbs' },
              { value: 'exalted', label: 'Exalted orbs' },
              { value: 'chaos', label: 'Chaos orbs' },
            ],
          },
          {
            type: 'number',
            key: 'minListings',
            label: 'Hide uniques with few listings',
            hint: 'Uniques with fewer listings than this have unreliable prices; 0 shows all',
            default: DEFAULT_SETTINGS.minListings,
            min: 0,
            max: 50,
            step: 1,
          },
        ],
      },
      {
        id: 'history',
        title: 'History',
        fields: [
          {
            type: 'boolean',
            key: 'recordHistory',
            label: 'Keep a local price history',
            hint: 'Saves one price a day for each item, so charts reach back past seven days',
            default: DEFAULT_SETTINGS.recordHistory,
          },
          {
            type: 'number',
            key: 'historyDays',
            label: 'Days of history to keep',
            default: DEFAULT_SETTINGS.historyDays,
            min: 14,
            max: 365,
            step: 1,
          },
        ],
      },
    ],
  },
};
