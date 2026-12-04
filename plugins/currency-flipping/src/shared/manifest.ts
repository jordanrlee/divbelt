import type { PluginManifest } from '@divbelt/core';
import { CATEGORIES, categoryLabel } from './rank';
import { DEFAULT_SETTINGS } from './types';

export const PANEL = 'watchlist';
export const PAGE = 'currency-flipping';

/** The settings key of one category toggle. */
export const categoryKey = (category: string): string => `cat${category}`;

export const REFRESH_OPTIONS = [
  { value: '60', label: 'Every hour' },
  { value: '120', label: 'Every 2 hours' },
  { value: '240', label: 'Every 4 hours' },
  { value: '480', label: 'Every 8 hours' },
] as const;

export const manifest: PluginManifest = {
  id: 'currency-flipping',
  name: 'Currency flipping',
  description:
    'Spreads between the exchange markets of each item, with history and a watchlist, from poe.ninja',
  icon: 'exchange',
  hotkeys: [{ id: 'toggle', label: 'Show or hide the flipping watchlist', default: null }],
  panels: [
    {
      id: PANEL,
      title: 'Flipping watchlist',
      anchor: 'right',
      defaultSize: { width: 400, height: 520 },
      interactive: true,
      transient: true,
      resizable: true,
    },
  ],
  pages: [{ id: PAGE, title: 'Currency flipping', icon: 'exchange', group: 'trade' }],
  settings: {
    sections: [
      {
        id: 'market',
        title: 'Market data',
        fields: [
          {
            type: 'select',
            key: 'refreshMinutes',
            label: 'Update the rates',
            hint: 'poe.ninja updates the exchange about once an hour, so faster updates bring nothing new',
            default: String(DEFAULT_SETTINGS.refreshMinutes),
            options: REFRESH_OPTIONS,
          },
          {
            type: 'number',
            key: 'minVolume',
            label: 'Hide items traded less than',
            hint: 'Daily volume in divine orbs; thin markets show spreads you cannot fill',
            default: DEFAULT_SETTINGS.minVolume,
            min: 0,
            max: 100,
            step: 0.5,
            unit: ' div',
          },
          {
            type: 'number',
            key: 'costPct',
            label: 'Cost per trade',
            hint: 'Covers the gap between orders and slippage; a round trip has three trades',
            default: DEFAULT_SETTINGS.costPct,
            min: 0,
            max: 5,
            step: 0.1,
            unit: '%',
          },
        ],
      },
      {
        id: 'categories',
        title: 'Categories',
        fields: CATEGORIES.map((c) => ({
          type: 'boolean' as const,
          key: categoryKey(c),
          label: categoryLabel(c),
          default: DEFAULT_SETTINGS.categories.includes(c),
        })),
      },
    ],
  },
};
