import type { PluginManifest } from '@divbelt/core';
import { SLOT_COUNT, slotHotkeyId } from './presets';

export const PLUGIN = 'chat-log';
export const PANEL = 'panel';
export const TOAST = 'toast';
export const HISTORY_MIN = 100;
export const HISTORY_MAX = 10_000;

export const manifest: PluginManifest = {
  id: PLUGIN,
  name: 'Chat log',
  description: 'Whispers, party and guild chat from Client.txt, with replies and your own messages to copy',
  icon: 'chat',
  hotkeys: [
    { id: 'toggle', label: 'Show or hide the chat log panel', default: 'Alt+M' },
    { id: 'reply-last', label: 'Copy a reply to the last whisper', default: 'Alt+Shift+M', gameOnly: true },
    ...Array.from({ length: SLOT_COUNT }, (_v, i) => ({
      id: slotHotkeyId(i + 1),
      label: `Copy custom message ${i + 1}`,
      default: null,
      gameOnly: true,
    })),
  ],
  panels: [
    {
      id: PANEL,
      title: 'Chat log',
      anchor: 'right',
      defaultSize: { width: 400, height: 560 },
      interactive: true,
      transient: true,
      resizable: true,
    },
    {
      id: TOAST,
      title: 'Copied message',
      anchor: 'bottom',
      defaultSize: { width: 400, height: 48 },
      interactive: false,
    },
  ],
  pages: [{ id: 'chat', title: 'Chat log', icon: 'chat', group: 'utilities' }],
  settings: {
    sections: [
      {
        id: 'log',
        title: 'What to keep',
        fields: [
          {
            type: 'boolean',
            key: 'party',
            label: 'Party chat',
            hint: 'Whispers are always kept',
            default: true,
          },
          { type: 'boolean', key: 'guild', label: 'Guild chat', default: true },
          {
            type: 'boolean',
            key: 'local',
            label: 'Local chat',
            hint: 'Also catches lines that game characters say',
            default: false,
          },
          { type: 'boolean', key: 'global', label: 'Global chat', default: false },
          { type: 'boolean', key: 'trade', label: 'Trade chat', default: false },
          {
            type: 'number',
            key: 'historyLimit',
            label: 'Messages to keep',
            hint: 'The oldest go first',
            default: 2000,
            min: HISTORY_MIN,
            max: HISTORY_MAX,
            step: 100,
          },
        ],
      },
      {
        id: 'copy',
        title: 'Copying',
        fields: [
          {
            type: 'boolean',
            key: 'toast',
            label: 'Show a note over the game',
            hint: 'A short note after a hotkey or panel copy',
            default: true,
          },
        ],
      },
    ],
  },
};
