import type { Catalog } from './catalog';

export interface CatalogResult {
  catalog: Catalog;
  error: string | null;
}

/** How the overlay panel shows its slots; kept across restarts. */
export interface ViewState {
  compact: boolean;
}
