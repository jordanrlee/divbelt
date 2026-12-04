import type { GameData } from '@divbelt/data';
import { resolveItem } from '@divbelt/data';
import { ItemParseError, parseItem, type Item } from '@divbelt/item-parser';
import {
  buildSearchSpec,
  searchUrl,
  toTradeQuery,
  type SearchOptions,
  type SearchSpec,
  type TradeClient,
} from '@divbelt/trade';
import type { Draft, Outcome, TradeLink } from '../shared/types';
import type { LinkStore } from './store';

export interface FromItemDeps {
  data(): Promise<GameData>;
  trade: Pick<TradeClient, 'search'>;
  league(): string;
}

export const emptyDraft = (id: number, league: string): Draft => ({
  id,
  state: 'loading',
  error: null,
  item: null,
  league,
  name: '',
  spec: null,
  linkId: null,
  url: null,
});

/** The name a new link starts with: the unique's name, or the base type. */
export const defaultName = (item: Pick<Item, 'name' | 'baseType' | 'rarity'>): string =>
  item.rarity === 'unique' && item.name ? item.name : item.baseType;

/** Turns copied item text into an editable draft search, not yet saved. */
export async function draftFromItem(
  text: string,
  id: number,
  deps: FromItemDeps,
  opts: SearchOptions,
): Promise<Draft> {
  const draft = emptyDraft(id, deps.league());
  let item: Item;
  try {
    item = parseItem(text);
  } catch (err) {
    return {
      ...draft,
      state: 'error',
      error: err instanceof ItemParseError ? 'That is not an item.' : String(err),
    };
  }
  draft.item = { name: item.name, baseType: item.baseType, rarity: item.rarity };
  draft.name = defaultName(item);
  try {
    draft.spec = buildSearchSpec(resolveItem(item, await deps.data()), opts);
  } catch (err) {
    return {
      ...draft,
      state: 'error',
      error: `Game data is missing: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
  return { ...draft, state: 'ready' };
}

/** Runs the search on the trade site and returns the link to its results. */
export async function searchLink(spec: SearchSpec, league: string, deps: FromItemDeps): Promise<string> {
  const res = await deps.trade.search(league, toTradeQuery(spec));
  if (!res.id) throw new Error('The trade site returned no search.');
  return searchUrl(league, res.id);
}

/** Saves the draft with the given name and search; updates the link when the draft was saved before. */
export async function saveDraft(
  draft: Draft,
  name: string,
  spec: SearchSpec,
  store: LinkStore,
  deps: FromItemDeps,
): Promise<Draft> {
  let url: string;
  try {
    url = await searchLink(spec, draft.league, deps);
  } catch (err) {
    return { ...draft, name, spec, state: 'error', error: err instanceof Error ? err.message : String(err) };
  }
  let saved: Outcome<TradeLink>;
  const byUrl = store.findByUrl(url);
  const target = draft.linkId !== null ? store.get(draft.linkId) : byUrl;
  if (target && byUrl && byUrl.id !== target.id)
    saved = { ok: false, error: `This search is already saved as "${byUrl.name}".` };
  else if (target) saved = store.update(target.id, { name, url }, spec);
  else saved = store.add({ name, url, spec });
  if (!saved.ok) return { ...draft, name, spec, state: 'error', error: saved.error };
  return {
    ...draft,
    state: 'saved',
    error: null,
    name: saved.value.name,
    spec,
    linkId: saved.value.id,
    url: saved.value.url,
  };
}
