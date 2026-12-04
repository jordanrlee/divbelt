import { APPEARANCE_ID, APPEARANCE_SETTINGS, type PluginManifest } from '@divbelt/core';

export const manifest: PluginManifest = {
  id: APPEARANCE_ID,
  name: 'Appearance',
  description: 'Accent color, overlay panel size and background, text size and motion',
  icon: 'palette',
  settings: APPEARANCE_SETTINGS,
  pages: [{ id: 'appearance', title: 'Appearance', icon: 'palette', pinned: true }],
};
