import type { PluginManifest } from '@divbelt/core';

export const manifest: PluginManifest = {
  id: 'community-crafts',
  name: 'Community crafts',
  description: 'Keep, share and replay crafts step by step as local files',
  icon: 'book',
  hotkeys: [
    { id: 'next', label: 'Go to the next step of the craft replay', default: 'Alt+PageDown' },
    { id: 'back', label: 'Go back one step in the craft replay', default: 'Alt+PageUp' },
  ],
  panels: [
    {
      id: 'replay',
      title: 'Craft replay',
      anchor: 'right',
      defaultSize: { width: 360, height: 340 },
      interactive: false,
      resizable: true,
    },
  ],
  pages: [{ id: 'crafts', title: 'Community crafts', icon: 'book', group: 'crafting' }],
  settings: {
    sections: [
      {
        id: 'files',
        title: 'Files',
        fields: [
          {
            type: 'path',
            key: 'exportFolder',
            label: 'Export folder',
            hint: 'Empty uses Documents/DivBelt/crafts',
            default: '',
          },
        ],
      },
      {
        id: 'replay',
        title: 'Replay panel',
        fields: [
          {
            type: 'number',
            key: 'textSize',
            label: 'Step text size',
            default: 18,
            min: 13,
            max: 28,
            step: 1,
            unit: 'px',
          },
        ],
      },
    ],
  },
};
