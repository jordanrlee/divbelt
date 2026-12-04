import type { PluginManifest } from '@divbelt/core';

export const manifest: PluginManifest = {
  id: 'notes',
  name: 'Notes',
  description: 'Notes and checklists that stay over the game',
  icon: 'note',
  hotkeys: [
    { id: 'toggle', label: 'Show or hide the notes panel', default: 'Alt+N' },
    { id: 'next', label: 'Show the next note', default: 'Alt+Shift+N' },
  ],
  panels: [
    {
      id: 'panel',
      title: 'Notes',
      anchor: 'right',
      defaultSize: { width: 320, height: 420 },
      interactive: false,
      resizable: true,
    },
  ],
  pages: [{ id: 'notes', title: 'Notes', icon: 'note', group: 'utilities' }],
  settings: {
    sections: [
      {
        id: 'overlay',
        title: 'Overlay panel',
        fields: [
          {
            type: 'number',
            key: 'textSize',
            label: 'Text size',
            default: 15,
            min: 11,
            max: 24,
            step: 1,
            unit: 'px',
          },
          {
            type: 'boolean',
            key: 'showFrame',
            label: 'Show a frame',
            hint: 'A slim header with the note title and a close button',
            default: true,
          },
          {
            type: 'select',
            key: 'dock',
            label: 'Dock to',
            hint: 'Aligns the note to this side of the panel; move the panel in Move panels mode',
            default: 'right',
            options: [
              { value: 'left', label: 'Left edge' },
              { value: 'right', label: 'Right edge' },
            ],
          },
        ],
      },
    ],
  },
};
