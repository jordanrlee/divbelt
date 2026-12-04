import type { PluginManifest } from '@divbelt/core';
import { LANGUAGES } from './languages';
import { DEFAULT_WARN_GAP } from './types';

export const manifest: PluginManifest = {
  id: 'campaign',
  name: 'Campaign',
  description: 'Zone guidance and act progress while you play the campaign',
  icon: 'flag',
  hotkeys: [{ id: 'toggle', label: 'Show or hide the campaign panel', default: 'Alt+C' }],
  panels: [
    {
      id: 'panel',
      title: 'Campaign',
      anchor: 'top-right',
      defaultSize: { width: 340, height: 420 },
      interactive: false,
      transient: false,
      resizable: true,
    },
  ],
  pages: [{ id: 'campaign', title: 'Campaign', icon: 'flag', group: 'league' }],
  settings: {
    sections: [
      {
        id: 'guidance',
        title: 'Guidance',
        fields: [
          {
            type: 'select',
            key: 'language',
            label: 'Language',
            hint: 'The language of the route steps',
            default: 'en',
            options: LANGUAGES.map((l) => ({ value: l.value, label: l.label })),
          },
          {
            type: 'number',
            key: 'warnGap',
            label: 'Warn when the area is this many levels above you',
            default: DEFAULT_WARN_GAP,
            min: 1,
            max: 20,
            step: 1,
            unit: 'levels',
          },
        ],
      },
    ],
  },
};
