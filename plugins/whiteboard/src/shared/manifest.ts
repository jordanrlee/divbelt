import type { PluginManifest } from '@divbelt/core';

export const manifest: PluginManifest = {
  id: 'whiteboard',
  name: 'Whiteboard',
  description: 'Draw over the game, with undo, redo and saved boards',
  icon: 'draw',
  hotkeys: [{ id: 'toggle', label: 'Show or hide the whiteboard', default: 'Alt+W' }],
  panels: [
    {
      id: 'board',
      title: 'Whiteboard',
      anchor: 'center',
      defaultSize: { width: 1100, height: 700 },
      interactive: true,
      resizable: true,
      framed: true,
      takesFocus: true,
    },
  ],
  pages: [{ id: 'boards', title: 'Whiteboard', icon: 'draw', group: 'utilities' }],
};
