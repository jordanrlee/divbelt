import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import AutoFixHighRounded from '@mui/icons-material/AutoFixHighRounded';
import BrushRounded from '@mui/icons-material/BrushRounded';
import CalculateRounded from '@mui/icons-material/CalculateRounded';
import ExtensionRounded from '@mui/icons-material/ExtensionRounded';
import FilterAltRounded from '@mui/icons-material/FilterAltRounded';
import FlagRounded from '@mui/icons-material/FlagRounded';
import GridViewRounded from '@mui/icons-material/GridViewRounded';
import InventoryRounded from '@mui/icons-material/InventoryRounded';
import KeyboardRounded from '@mui/icons-material/KeyboardRounded';
import LinkRounded from '@mui/icons-material/LinkRounded';
import LocalOfferRounded from '@mui/icons-material/LocalOfferRounded';
import MapRounded from '@mui/icons-material/MapRounded';
import PeopleRounded from '@mui/icons-material/PeopleRounded';
import SavingsRounded from '@mui/icons-material/SavingsRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import ShowChartRounded from '@mui/icons-material/ShowChartRounded';
import StickyNote2Rounded from '@mui/icons-material/StickyNote2Rounded';
import TimerRounded from '@mui/icons-material/TimerRounded';
import TrendingUpRounded from '@mui/icons-material/TrendingUpRounded';
import TuneRounded from '@mui/icons-material/TuneRounded';
import AccountTreeRounded from '@mui/icons-material/AccountTreeRounded';
import DonutLargeRounded from '@mui/icons-material/DonutLargeRounded';
import HelpRounded from '@mui/icons-material/HelpRounded';
import CompareArrowsRounded from '@mui/icons-material/CompareArrowsRounded';
import UpgradeRounded from '@mui/icons-material/UpgradeRounded';
import WhatshotRounded from '@mui/icons-material/WhatshotRounded';
import DiamondRounded from '@mui/icons-material/DiamondRounded';
import PaletteRounded from '@mui/icons-material/PaletteRounded';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import HandymanRounded from '@mui/icons-material/HandymanRounded';
import MenuBookRounded from '@mui/icons-material/MenuBookRounded';
import CurrencyExchangeRounded from '@mui/icons-material/CurrencyExchangeRounded';
import ForumRounded from '@mui/icons-material/ForumRounded';
import type { ReactNode } from 'react';

const ICONS: Record<string, ReactNode> = {
  price: <LocalOfferRounded />,
  info: <SearchRounded />,
  note: <StickyNote2Rounded />,
  draw: <BrushRounded />,
  regex: <TuneRounded />,
  link: <LinkRounded />,
  map: <MapRounded />,
  timer: <TimerRounded />,
  people: <PeopleRounded />,
  wheel: <DonutLargeRounded />,
  keyboard: <KeyboardRounded />,
  chart: <ShowChartRounded />,
  calc: <CalculateRounded />,
  filter: <FilterAltRounded />,
  stash: <InventoryRounded />,
  grid: <GridViewRounded />,
  craft: <AutoFixHighRounded />,
  flag: <FlagRounded />,
  savings: <SavingsRounded />,
  trend: <TrendingUpRounded />,
  tree: <AccountTreeRounded />,
  help: <HelpRounded />,
  compare: <CompareArrowsRounded />,
  upgrade: <UpgradeRounded />,
  heat: <WhatshotRounded />,
  gem: <DiamondRounded />,
  palette: <PaletteRounded />,
  import: <DownloadRounded />,
  build: <HandymanRounded />,
  book: <MenuBookRounded />,
  exchange: <CurrencyExchangeRounded />,
  chat: <ForumRounded />,
  assistant: <AutoAwesomeRounded />,
};

export const pluginIcon = (name: string): ReactNode => ICONS[name] ?? <ExtensionRounded />;
