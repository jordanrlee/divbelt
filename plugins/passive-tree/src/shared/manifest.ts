import type { PluginManifest } from '@divbelt/core';

export const manifest: PluginManifest = {
  id: 'passive-tree',
  name: 'Passive tree',
  description: 'The passive tree with search, the active build and a simple planner',
  icon: 'tree',
  pages: [{ id: 'tree', title: 'Passive tree', icon: 'tree', group: 'build' }],
};
