import { buildCatalog } from '../src/shared/catalog';
import { augmentView } from '../src/shared/plan';
import type { AugmentView, Catalog } from '../src/shared/types';
import augments from './fixtures/augments.json';
import bases from './fixtures/base-items.json';

export const files = () => ({ augments, bases });

/** The catalog built from the cut RePoE fixtures. */
export const fixtureCatalog = (version: string | null = '0.5.5', now = 1_000): Catalog =>
  buildCatalog(files(), version, now);

/** Views of every fixture augment that fits a slot, without icons or prices. */
export const viewsFor = (slot: string, catalog: Catalog = fixtureCatalog()): AugmentView[] =>
  catalog.augments
    .map((a) => augmentView(a, slot, { icon: null, price: null }))
    .filter((v): v is AugmentView => v !== null);
