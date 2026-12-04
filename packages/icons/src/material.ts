import AcUnitRounded from '@mui/icons-material/AcUnitRounded';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import ArrowDownwardRounded from '@mui/icons-material/ArrowDownwardRounded';
import ArrowForwardRounded from '@mui/icons-material/ArrowForwardRounded';
import ArrowUpwardRounded from '@mui/icons-material/ArrowUpwardRounded';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import BlockRounded from '@mui/icons-material/BlockRounded';
import BoltRounded from '@mui/icons-material/BoltRounded';
import BookmarkRounded from '@mui/icons-material/BookmarkRounded';
import CancelRounded from '@mui/icons-material/CancelRounded';
import CastleRounded from '@mui/icons-material/CastleRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import ConstructionRounded from '@mui/icons-material/ConstructionRounded';
import DangerousRounded from '@mui/icons-material/DangerousRounded';
import DiamondRounded from '@mui/icons-material/DiamondRounded';
import DirectionsRunRounded from '@mui/icons-material/DirectionsRunRounded';
import EmojiEventsRounded from '@mui/icons-material/EmojiEventsRounded';
import ErrorRounded from '@mui/icons-material/ErrorRounded';
import ExploreRounded from '@mui/icons-material/ExploreRounded';
import FavoriteRounded from '@mui/icons-material/FavoriteRounded';
import FlagRounded from '@mui/icons-material/FlagRounded';
import GroupRounded from '@mui/icons-material/GroupRounded';
import HealingRounded from '@mui/icons-material/HealingRounded';
import HelpRounded from '@mui/icons-material/HelpRounded';
import HomeRounded from '@mui/icons-material/HomeRounded';
import HourglassEmptyRounded from '@mui/icons-material/HourglassEmptyRounded';
import InfoRounded from '@mui/icons-material/InfoRounded';
import Inventory2Rounded from '@mui/icons-material/Inventory2Rounded';
import KeyRounded from '@mui/icons-material/KeyRounded';
import LightbulbRounded from '@mui/icons-material/LightbulbRounded';
import LocalFireDepartmentRounded from '@mui/icons-material/LocalFireDepartmentRounded';
import LockRounded from '@mui/icons-material/LockRounded';
import MapRounded from '@mui/icons-material/MapRounded';
import PaidRounded from '@mui/icons-material/PaidRounded';
import PersonRounded from '@mui/icons-material/PersonRounded';
import PetsRounded from '@mui/icons-material/PetsRounded';
import PlaceRounded from '@mui/icons-material/PlaceRounded';
import PsychologyRounded from '@mui/icons-material/PsychologyRounded';
import PushPinRounded from '@mui/icons-material/PushPinRounded';
import RepeatRounded from '@mui/icons-material/RepeatRounded';
import SavingsRounded from '@mui/icons-material/SavingsRounded';
import ScheduleRounded from '@mui/icons-material/ScheduleRounded';
import ScienceRounded from '@mui/icons-material/ScienceRounded';
import ShieldRounded from '@mui/icons-material/ShieldRounded';
import ShoppingCartRounded from '@mui/icons-material/ShoppingCartRounded';
import StarRounded from '@mui/icons-material/StarRounded';
import TimerRounded from '@mui/icons-material/TimerRounded';
import TrendingDownRounded from '@mui/icons-material/TrendingDownRounded';
import TrendingUpRounded from '@mui/icons-material/TrendingUpRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import WarningRounded from '@mui/icons-material/WarningRounded';
import WaterDropRounded from '@mui/icons-material/WaterDropRounded';
import WhatshotRounded from '@mui/icons-material/WhatshotRounded';
import type { SvgIconComponent } from '@mui/icons-material';

import type { IconPack, PackIcon } from './types';

const icon = (name: string, Svg: SvgIconComponent, words = ''): PackIcon => ({ name, words, Svg });

/** Hand-picked icons with game search words; they load with the app and show first. */
export const FEATURED: readonly PackIcon[] = [
  icon('star', StarRounded, 'favourite important'),
  icon('warning', WarningRounded, 'careful danger'),
  icon('error', ErrorRounded, 'alert'),
  icon('info', InfoRounded, 'note'),
  icon('help', HelpRounded, 'question'),
  icon('lightbulb', LightbulbRounded, 'tip idea'),
  icon('check_circle', CheckCircleRounded, 'done yes'),
  icon('cancel', CancelRounded, 'no wrong'),
  icon('block', BlockRounded, 'avoid skip'),
  icon('dangerous', DangerousRounded, 'boss deadly skull'),
  icon('flag', FlagRounded, 'goal checkpoint'),
  icon('bookmark', BookmarkRounded, 'save'),
  icon('push_pin', PushPinRounded, 'pin'),
  icon('bolt', BoltRounded, 'lightning shock'),
  icon('local_fire_department', LocalFireDepartmentRounded, 'fire ignite burn'),
  icon('ac_unit', AcUnitRounded, 'cold ice freeze chill'),
  icon('whatshot', WhatshotRounded, 'hot chaos'),
  icon('favorite', FavoriteRounded, 'life heart'),
  icon('water_drop', WaterDropRounded, 'mana flask'),
  icon('healing', HealingRounded, 'regen recovery'),
  icon('shield', ShieldRounded, 'armour defence energy'),
  icon('science', ScienceRounded, 'flask potion craft'),
  icon('auto_awesome', AutoAwesomeRounded, 'spirit magic sparkle'),
  icon('psychology', PsychologyRounded, 'passive skill mind'),
  icon('diamond', DiamondRounded, 'gem divine jewel'),
  icon('paid', PaidRounded, 'currency coin exalt gold'),
  icon('savings', SavingsRounded, 'profit bank'),
  icon('shopping_cart', ShoppingCartRounded, 'buy trade'),
  icon('inventory_2', Inventory2Rounded, 'stash box loot'),
  icon('emoji_events', EmojiEventsRounded, 'trophy reward'),
  icon('key', KeyRounded, 'key unlock'),
  icon('lock', LockRounded, 'locked'),
  icon('construction', ConstructionRounded, 'craft build tool'),
  icon('map', MapRounded, 'atlas waystone'),
  icon('explore', ExploreRounded, 'compass'),
  icon('place', PlaceRounded, 'location waypoint'),
  icon('castle', CastleRounded, 'act town fortress'),
  icon('home', HomeRounded, 'hideout'),
  icon('directions_run', DirectionsRunRounded, 'speed run'),
  icon('timer', TimerRounded, 'speedrun time'),
  icon('schedule', ScheduleRounded, 'clock time'),
  icon('hourglass_empty', HourglassEmptyRounded, 'wait'),
  icon('repeat', RepeatRounded, 'again loop farm'),
  icon('visibility', VisibilityRounded, 'look watch'),
  icon('pets', PetsRounded, 'beast minion'),
  icon('group', GroupRounded, 'party'),
  icon('person', PersonRounded, 'character'),
  icon('trending_up', TrendingUpRounded, 'up price rise'),
  icon('trending_down', TrendingDownRounded, 'down price fall'),
  icon('arrow_forward', ArrowForwardRounded, 'right next'),
  icon('arrow_back', ArrowBackRounded, 'left'),
  icon('arrow_upward', ArrowUpwardRounded, 'up'),
  icon('arrow_downward', ArrowDownwardRounded, 'down'),
];

// every Rounded icon as its own chunk, loaded the first time it shows
const MODULES = import.meta.glob<{ default: SvgIconComponent }>(
  '../node_modules/@mui/icons-material/*Rounded.mjs',
);

/** "LocalFireDepartmentRounded.mjs" as "local_fire_department"; digits split off as Material names do. */
export function materialName(file: string): string {
  return file
    .replace(/^.*\//, '')
    .replace(/Rounded\.mjs$/, '')
    .replace(/([a-z])([A-Z0-9])/g, '$1_$2')
    .replace(/([0-9])([A-Za-z])/g, '$1_$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1_$2')
    .toLowerCase();
}

const featured = new Set(FEATURED.map((i) => i.name));

/** Google Material Icons, Rounded style, from @mui/icons-material. */
export const MATERIAL: IconPack = {
  id: 'material',
  name: 'Material',
  license: 'Apache License 2.0',
  url: 'https://fonts.google.com/icons',
  icons: [
    ...FEATURED,
    ...Object.entries(MODULES)
      .map(([file, load]): PackIcon => ({
        name: materialName(file),
        words: '',
        load: () => load().then((m) => m.default),
      }))
      .filter((i) => !featured.has(i.name))
      .sort((a, b) => a.name.localeCompare(b.name)),
  ],
};
