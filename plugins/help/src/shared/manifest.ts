import type { PluginManifest } from '@divbelt/core';

export const manifest: PluginManifest = {
  id: 'help',
  name: 'Help',
  description: 'Getting started, a guide for every tool, your hotkeys and a first-run tour',
  icon: 'help',
  pages: [{ id: 'help', title: 'Help', icon: 'help', pinned: true }],
};
