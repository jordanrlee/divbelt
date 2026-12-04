import type { PluginManifest } from '@divbelt/core';

export const PLUGIN = 'selection-wheel';
/** The wheel that takes keyboard focus as it opens, so number keys and click-outside work. */
export const PANEL_FOCUS = 'wheel';
/** The same wheel without focus, so the game keeps the keyboard. */
export const PANEL_QUIET = 'wheel-quiet';
export const PAGE = 'editor';
export const WHEEL_PX = 340;

const wheelPanel = (id: string, title: string, takesFocus: boolean) => ({
  id,
  title,
  anchor: 'cursor-center' as const,
  defaultSize: { width: WHEEL_PX, height: WHEEL_PX },
  interactive: true,
  transient: true,
  bare: true,
  takesFocus,
});

export const manifest: PluginManifest = {
  id: PLUGIN,
  name: 'Selection wheel',
  description: 'A radial launcher at the cursor for tool panels, app pages and links',
  icon: 'wheel',
  hotkeys: [{ id: 'toggle', label: 'Open the selection wheel', default: 'Ctrl+Space' }],
  panels: [
    wheelPanel(PANEL_FOCUS, 'Selection wheel', true),
    wheelPanel(PANEL_QUIET, 'Selection wheel without focus', false),
  ],
  pages: [{ id: PAGE, title: 'Selection wheel', icon: 'wheel', group: 'utilities' }],
  settings: {
    sections: [
      {
        id: 'wheel',
        title: 'Wheel',
        fields: [
          {
            type: 'boolean',
            key: 'iconsOnly',
            label: 'Show icons only',
            hint: 'Slices show their icon; the middle shows the label of the slice under the mouse',
            default: false,
          },
          {
            type: 'boolean',
            key: 'takeFocus',
            label: 'Take focus when the wheel opens',
            hint: 'Number keys and a click outside work; turn off to keep the keyboard in the game',
            default: true,
          },
        ],
      },
    ],
  },
};
