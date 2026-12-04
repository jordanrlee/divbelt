import { definePlugin, ToolError, z, type MainContext } from '@divbelt/plugin-api';
import { manifest } from '../shared/manifest';
import type { InfoResult, SearchHit } from '../shared/types';
import {
  describeBase,
  describeText,
  describeUnique,
  emptyResult,
  errorResult,
  searchNames,
  type Described,
  type UniqueSource,
} from './describe';

/** Wires the hotkey, the transient and pinned panels, and the lookup page. */
export function activateItemInfo(ctx: MainContext): void {
  const s = ctx.services;
  let current: InfoResult | null = null;
  let pinned: InfoResult | null = null;
  let counter = 0;

  const publish = (r: InfoResult) => {
    if (current && r.id < current.id) return;
    current = r;
    ctx.emit('result', r);
  };
  const withIcon = async ({ result, art }: Described): Promise<InfoResult> => {
    if (!art) return result;
    try {
      return { ...result, icon: await s.icon(art) };
    } catch {
      return result;
    }
  };
  const dataError = (id: number, err: unknown) =>
    errorResult(id, `Game data is missing: ${err instanceof Error ? err.message : String(err)}`);

  const show = async () => {
    const id = ++counter;
    const text = await s.captureItem({ advanced: true });
    if (!text) {
      publish(errorResult(id, 'No item under the cursor. Hover an item, then press the hotkey.'));
      ctx.overlay.open('info', { id });
      return;
    }
    publish(emptyResult(id));
    ctx.overlay.open('info', { id });
    try {
      publish(await withIcon(describeText(text, id, await s.data())));
    } catch (err) {
      ctx.log.error('item info failed', err);
      publish(dataError(id, err));
    }
  };

  ctx.hotkeys.on('show', () => void show());
  ctx.handle('current', () => current);
  ctx.handle('pinned', () => pinned);
  ctx.handle('pin', () => {
    if (!current || current.state !== 'done') return;
    pinned = current;
    ctx.overlay.close('info');
    ctx.overlay.open('pinned', { id: pinned.id });
    ctx.emit('pinned', pinned);
  });
  ctx.handle('unpin', () => {
    if (!pinned) return;
    const back = { ...pinned, id: ++counter };
    pinned = null;
    ctx.overlay.close('pinned');
    ctx.emit('pinned', null);
    publish(back);
    ctx.overlay.open('info', { id: back.id });
  });
  // the unique's base and mods come with the poe.ninja prices of the user's league
  const uniqueSource = async (name: string): Promise<UniqueSource> => {
    try {
      const prices = await s.economy.prices();
      const detail = prices.uniqueDetail(name);
      return detail ? { detail } : { detail: null, league: prices.snapshot.league, error: null };
    } catch (err) {
      ctx.log.warn('unique details failed', err);
      return { detail: null, league: null, error: err instanceof Error ? err.message : String(err) };
    }
  };

  const lookup = async (kind: SearchHit['kind'], name: string, id: number): Promise<Described> => {
    const data = await s.data();
    return kind === 'unique'
      ? describeUnique(name, id, data, await uniqueSource(name))
      : describeBase(name, id, data);
  };

  ctx.handle('search', async (query: string): Promise<SearchHit[]> => searchNames(query, await s.data()));
  ctx.handle('lookup', async (kind: SearchHit['kind'], name: string): Promise<InfoResult> => {
    const id = ++counter;
    try {
      return await withIcon(await lookup(kind, name, id));
    } catch (err) {
      ctx.log.error('item lookup failed', err);
      return dataError(id, err);
    }
  });

  /** A result without the art and the counter, for Claude. */
  const forTool = (r: InfoResult) => {
    if (r.state === 'error') throw new ToolError(r.error ?? 'The item could not be read.');
    const { id: _id, icon: _icon, state: _state, error: _error, ...rest } = r;
    return rest;
  };
  ctx.tool(
    {
      name: 'describe',
      title: 'Describe an item',
      description:
        'Reads item text the player gives you (the text Ctrl+C or Ctrl+Alt+C copies in the game): base facts, each mod with its tier and roll range where game data knows it, and corruption facts.',
      input: z.object({ text: z.string().min(10).max(20_000) }),
      access: 'read',
    },
    async ({ text }) => forTool(describeText(text, 0, await s.data()).result),
  );
  ctx.tool(
    {
      name: 'lookup',
      title: 'Look up a base or unique',
      description:
        'Facts about a base type (the mods it can roll) or a unique item (its lines), by name. item_info_search finds names.',
      input: z.object({ kind: z.enum(['base', 'unique']), name: z.string().min(1).max(120) }),
      access: 'read',
    },
    async ({ kind, name }) => forTool((await lookup(kind, name, 0)).result),
  );
  ctx.tool(
    {
      name: 'search',
      title: 'Find base and unique names',
      description: 'Base types and uniques whose name has the words given, with their item class.',
      input: z.object({ query: z.string().min(1).max(100) }),
      access: 'read',
    },
    async ({ query }) => searchNames(query, await s.data()),
  );
}

export default definePlugin({ manifest, activate: activateItemInfo });
