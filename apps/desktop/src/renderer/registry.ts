import type { UiPlugin } from '@divbelt/plugin-api/ui';
import priceCheck from '@divbelt/plugin-price-check/ui';
import appearance from '@divbelt/plugin-appearance/ui';
import ascendancyPicker from '@divbelt/plugin-ascendancy-picker/ui';
import augments from '@divbelt/plugin-augments/ui';
import buildImport from '@divbelt/plugin-build-import/ui';
import campaign from '@divbelt/plugin-campaign/ui';
import chatLog from '@divbelt/plugin-chat-log/ui';
import claude from '@divbelt/plugin-claude/ui';
import communityCrafts from '@divbelt/plugin-community-crafts/ui';
import compareItem from '@divbelt/plugin-compare-item/ui';
import crafting from '@divbelt/plugin-crafting/ui';
import currencyFlipping from '@divbelt/plugin-currency-flipping/ui';
import economy from '@divbelt/plugin-economy/ui';
import heatmap from '@divbelt/plugin-heatmap/ui';
import help from '@divbelt/plugin-help/ui';
import instilling from '@divbelt/plugin-instilling/ui';
import inventoryValue from '@divbelt/plugin-inventory-value/ui';
import itemInfo from '@divbelt/plugin-item-info/ui';
import keyboardLayout from '@divbelt/plugin-keyboard-layout/ui';
import lootFilter from '@divbelt/plugin-loot-filter/ui';
import notes from '@divbelt/plugin-notes/ui';
import passiveTree from '@divbelt/plugin-passive-tree/ui';
import pob from '@divbelt/plugin-pob/ui';
import quickUpgrade from '@divbelt/plugin-quick-upgrade/ui';
import regex from '@divbelt/plugin-regex/ui';
import ritualLoot from '@divbelt/plugin-ritual-loot/ui';
import runeRewards from '@divbelt/plugin-rune-rewards/ui';
import selectionWheel from '@divbelt/plugin-selection-wheel/ui';
import speedrun from '@divbelt/plugin-speedrun/ui';
import stashOverlay from '@divbelt/plugin-stash-overlay/ui';
import tradeLinks from '@divbelt/plugin-trade-links/ui';
import wellOfSouls from '@divbelt/plugin-well-of-souls/ui';
import whiteboard from '@divbelt/plugin-whiteboard/ui';

/** Every bundled plugin's UI part. */
export const UI_PLUGINS: UiPlugin[] = [
  priceCheck,
  appearance,
  ascendancyPicker,
  augments,
  buildImport,
  campaign,
  chatLog,
  claude,
  communityCrafts,
  compareItem,
  crafting,
  currencyFlipping,
  economy,
  heatmap,
  help,
  instilling,
  inventoryValue,
  itemInfo,
  keyboardLayout,
  lootFilter,
  notes,
  passiveTree,
  pob,
  quickUpgrade,
  regex,
  ritualLoot,
  runeRewards,
  selectionWheel,
  speedrun,
  stashOverlay,
  tradeLinks,
  wellOfSouls,
  whiteboard,
];

export const uiPlugin = (id: string): UiPlugin | undefined => UI_PLUGINS.find((p) => p.id === id);
