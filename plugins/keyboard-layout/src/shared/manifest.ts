import type { PluginManifest } from '@divbelt/core';

export const manifest: PluginManifest = {
  id: 'keyboard-layout',
  name: 'Keyboard',
  description: 'A keyboard and mouse diagram with your game bindings and tool hotkeys',
  icon: 'keyboard',
  hotkeys: [{ id: 'toggle', label: 'Show or hide the keyboard panel', default: 'Alt+K' }],
  panels: [
    {
      id: 'panel',
      title: 'Keyboard',
      anchor: 'bottom',
      defaultSize: { width: 1280, height: 360 },
      interactive: false,
      resizable: true,
    },
  ],
  pages: [{ id: 'keyboard', title: 'Keyboard', icon: 'keyboard', group: 'utilities' }],
};
