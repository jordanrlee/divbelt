import { defineUi } from '@divbelt/plugin-api/ui';
import { FavoritesPanel } from './FavoritesPanel';
import { LinksPage } from './LinksPage';
import { SavePanel } from './SavePanel';

export default defineUi({
  id: 'trade-links',
  panels: { saved: SavePanel, favorites: FavoritesPanel },
  pages: { links: LinksPage },
});
