import type { MainPlugin } from '@divbelt/plugin-api';
import priceCheck from '@divbelt/plugin-price-check/main';
import appearance from '@divbelt/plugin-appearance/main';
import ascendancyPicker from '@divbelt/plugin-ascendancy-picker/main';
import augments from '@divbelt/plugin-augments/main';
import buildImport from '@divbelt/plugin-build-import/main';
import campaign from '@divbelt/plugin-campaign/main';
import chatLog from '@divbelt/plugin-chat-log/main';
import claude from '@divbelt/plugin-claude/main';
import communityCrafts from '@divbelt/plugin-community-crafts/main';
import compareItem from '@divbelt/plugin-compare-item/main';
import crafting from '@divbelt/plugin-crafting/main';
import currencyFlipping from '@divbelt/plugin-currency-flipping/main';
import economy from '@divbelt/plugin-economy/main';
import heatmap from '@divbelt/plugin-heatmap/main';
import help from '@divbelt/plugin-help/main';
import instilling from '@divbelt/plugin-instilling/main';
import inventoryValue from '@divbelt/plugin-inventory-value/main';
import itemInfo from '@divbelt/plugin-item-info/main';
import keyboardLayout from '@divbelt/plugin-keyboard-layout/main';
import lootFilter from '@divbelt/plugin-loot-filter/main';
import notes from '@divbelt/plugin-notes/main';
import passiveTree from '@divbelt/plugin-passive-tree/main';
import pob from '@divbelt/plugin-pob/main';
import quickUpgrade from '@divbelt/plugin-quick-upgrade/main';
import regex from '@divbelt/plugin-regex/main';
import ritualLoot from '@divbelt/plugin-ritual-loot/main';
import runeRewards from '@divbelt/plugin-rune-rewards/main';
import selectionWheel from '@divbelt/plugin-selection-wheel/main';
import speedrun from '@divbelt/plugin-speedrun/main';
import stashOverlay from '@divbelt/plugin-stash-overlay/main';
import tradeLinks from '@divbelt/plugin-trade-links/main';
import wellOfSouls from '@divbelt/plugin-well-of-souls/main';
import whiteboard from '@divbelt/plugin-whiteboard/main';

/** Every bundled plugin's main part, in the order they load. */
export const MAIN_PLUGINS: MainPlugin[] = [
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
