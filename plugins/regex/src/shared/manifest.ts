import type { PluginManifest } from '@divbelt/core';
import { SLOT_COUNT, slotHotkeyId } from './presets';

export const PANEL = 'panel';

export const manifest: PluginManifest = {
  id: 'regex',
  name: 'Regex',
  description:
    'Builds search text for stash, vendor, waystones, tablets and relics, and pastes it into the game',
  icon: 'regex',
  hotkeys: [
    ...Array.from({ length: SLOT_COUNT }, (_v, i) => ({
      id: slotHotkeyId(i),
      label: `Paste slot ${i + 1} of the active preset`,
      default: `Shift+${i + 1}`,
      gameOnly: true,
    })),
    { id: 'toggle', label: 'Show or hide the regex panel', default: 'Alt+R' },
  ],
  panels: [
    {
      id: PANEL,
      title: 'Regex',
      anchor: 'right',
      defaultSize: { width: 340, height: 480 },
      interactive: true,
      resizable: true,
    },
  ],
  pages: [{ id: 'builder', title: 'Regex', icon: 'regex', group: 'stash' }],
};
