import type { PluginManifest } from '@divbelt/core';
import { className } from './item';
import { DEFAULT_SETTINGS, OMEN_NAMES } from './types';

export const PANEL = 'panel';
export const PAGE = 'well-of-souls';

/** Every item class with a desecration pool, in the order of the data. */
export const ITEM_CLASSES = [
  'Amulets',
  'Belts',
  'Body Armours',
  'Boots',
  'Bows',
  'Bucklers',
  'Claws',
  'Crossbows',
  'Daggers',
  'Diamond Jewels',
  'Emerald Jewels',
  'Flails',
  'Foci',
  'Gloves',
  'Helmets',
  'One Hand Axes',
  'One Hand Maces',
  'One Hand Swords',
  'Quarterstaves',
  'Quivers',
  'Rings',
  'Ruby Jewels',
  'Sapphire Jewels',
  'Sceptres',
  'Shields',
  'Spears',
  'Staves',
  'Talismans',
  'Time-Lost Diamond Jewels',
  'Time-Lost Emerald Jewels',
  'Time-Lost Ruby Jewels',
  'Time-Lost Sapphire Jewels',
  'Traps',
  'Two Hand Axes',
  'Two Hand Maces',
  'Two Hand Swords',
  'Wands',
] as const;

export const BONE_OPTIONS = [
  { value: 'gnawed', label: 'Gnawed, item level 64 or lower' },
  { value: 'preserved', label: 'Preserved, every tier' },
  { value: 'ancient', label: 'Ancient, mod level 40 or higher' },
];

export const OMEN_OPTIONS = [
  { value: 'none', label: 'No omen' },
  { value: 'amanamu', label: OMEN_NAMES.amanamu },
  { value: 'ulaman', label: OMEN_NAMES.ulaman },
  { value: 'kurgal', label: OMEN_NAMES.kurgal },
];

export const CLASS_OPTIONS = [
  { value: 'auto', label: 'Read from the screen' },
  ...ITEM_CLASSES.map((c) => ({ value: c, label: className(c) })),
];

export const manifest: PluginManifest = {
  id: 'well-of-souls',
  name: 'Well of Souls',
  description: 'Reads the revealed desecrated mods on screen and shows the tier and weight of each choice',
  icon: 'heat',
  hotkeys: [{ id: 'scan', label: 'Read the revealed desecrated mods', default: 'Ctrl+Shift+W' }],
  panels: [
    {
      id: PANEL,
      title: 'Well of Souls',
      anchor: 'right',
      defaultSize: { width: 420, height: 512 },
      interactive: false,
      transient: true,
    },
  ],
  pages: [{ id: PAGE, title: 'Well of Souls', icon: 'heat', group: 'league' }],
  settings: {
    sections: [
      {
        id: 'reveal',
        title: 'Reveal',
        fields: [
          {
            type: 'select',
            key: 'bone',
            label: 'Bone',
            hint: 'The bone tier you desecrate with; it limits which tiers a reveal can offer',
            default: DEFAULT_SETTINGS.bone,
            options: BONE_OPTIONS,
          },
          {
            type: 'select',
            key: 'omen',
            label: 'Omen',
            hint: 'An omen limits the named mods a reveal offers to one family',
            default: DEFAULT_SETTINGS.omen,
            options: OMEN_OPTIONS,
          },
          {
            type: 'select',
            key: 'itemClass',
            label: 'Item type',
            hint: 'Pick it when the screen read gets the item wrong',
            default: DEFAULT_SETTINGS.itemClass,
            options: CLASS_OPTIONS,
          },
          {
            type: 'boolean',
            key: 'showTags',
            label: 'Show mod tags in the panel',
            default: DEFAULT_SETTINGS.showTags,
          },
        ],
      },
    ],
  },
};
