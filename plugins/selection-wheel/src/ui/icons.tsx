import AccountTreeRounded from '@mui/icons-material/AccountTreeRounded';
import AutoFixHighRounded from '@mui/icons-material/AutoFixHighRounded';
import BrushRounded from '@mui/icons-material/BrushRounded';
import CalculateRounded from '@mui/icons-material/CalculateRounded';
import CompareArrowsRounded from '@mui/icons-material/CompareArrowsRounded';
import DiamondRounded from '@mui/icons-material/DiamondRounded';
import DonutLargeRounded from '@mui/icons-material/DonutLargeRounded';
import FilterAltRounded from '@mui/icons-material/FilterAltRounded';
import FlagRounded from '@mui/icons-material/FlagRounded';
import GridViewRounded from '@mui/icons-material/GridViewRounded';
import HelpRounded from '@mui/icons-material/HelpRounded';
import InventoryRounded from '@mui/icons-material/InventoryRounded';
import KeyboardRounded from '@mui/icons-material/KeyboardRounded';
import LinkRounded from '@mui/icons-material/LinkRounded';
import LocalOfferRounded from '@mui/icons-material/LocalOfferRounded';
import MapRounded from '@mui/icons-material/MapRounded';
import PaletteRounded from '@mui/icons-material/PaletteRounded';
import PeopleRounded from '@mui/icons-material/PeopleRounded';
import SavingsRounded from '@mui/icons-material/SavingsRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import ShowChartRounded from '@mui/icons-material/ShowChartRounded';
import StickyNote2Rounded from '@mui/icons-material/StickyNote2Rounded';
import TimerRounded from '@mui/icons-material/TimerRounded';
import TrendingUpRounded from '@mui/icons-material/TrendingUpRounded';
import TuneRounded from '@mui/icons-material/TuneRounded';
import UpgradeRounded from '@mui/icons-material/UpgradeRounded';
import WhatshotRounded from '@mui/icons-material/WhatshotRounded';
import type { SvgIconComponent } from '@mui/icons-material';
import type { IconName } from '../shared/layouts';

/** Each slice icon with the name the editor shows for it. */
export const ICONS: Record<IconName, { Icon: SvgIconComponent; label: string }> = {
  price: { Icon: LocalOfferRounded, label: 'Price tag' },
  info: { Icon: SearchRounded, label: 'Magnifier' },
  note: { Icon: StickyNote2Rounded, label: 'Note' },
  draw: { Icon: BrushRounded, label: 'Brush' },
  regex: { Icon: TuneRounded, label: 'Sliders' },
  link: { Icon: LinkRounded, label: 'Link' },
  map: { Icon: MapRounded, label: 'Map' },
  timer: { Icon: TimerRounded, label: 'Timer' },
  people: { Icon: PeopleRounded, label: 'People' },
  wheel: { Icon: DonutLargeRounded, label: 'Wheel' },
  keyboard: { Icon: KeyboardRounded, label: 'Keyboard' },
  chart: { Icon: ShowChartRounded, label: 'Chart' },
  calc: { Icon: CalculateRounded, label: 'Calculator' },
  filter: { Icon: FilterAltRounded, label: 'Filter' },
  stash: { Icon: InventoryRounded, label: 'Stash' },
  grid: { Icon: GridViewRounded, label: 'Grid' },
  craft: { Icon: AutoFixHighRounded, label: 'Magic wand' },
  flag: { Icon: FlagRounded, label: 'Flag' },
  savings: { Icon: SavingsRounded, label: 'Piggy bank' },
  trend: { Icon: TrendingUpRounded, label: 'Trend' },
  tree: { Icon: AccountTreeRounded, label: 'Tree' },
  help: { Icon: HelpRounded, label: 'Question mark' },
  compare: { Icon: CompareArrowsRounded, label: 'Arrows' },
  upgrade: { Icon: UpgradeRounded, label: 'Upgrade' },
  heat: { Icon: WhatshotRounded, label: 'Flame' },
  gem: { Icon: DiamondRounded, label: 'Gem' },
  palette: { Icon: PaletteRounded, label: 'Palette' },
};
