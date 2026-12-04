import { CharacterError, fetchCharacters } from '@divbelt/characters';
import { definePlugin } from '@divbelt/plugin-api';
import { buildsUrl, checkNinjaUrl, isAscendancy } from '../shared/classes';
import { manifest } from '../shared/manifest';
import type { CharacterState, Outcome } from '../shared/types';
import { readCache, writeCache } from './cache';

const PAGE = 'tool:ascendancy-picker/characters';

export default definePlugin({
  manifest,
  activate(ctx) {
    const s = ctx.services;
    const account = () => String(ctx.settings.get().accountTag ?? '').trim();
    const loads = new Map<string, Promise<CharacterState>>();

    const state = (error: string | null = null): CharacterState => {
      const acc = account();
      const hit = acc ? readCache(ctx.store, acc) : null;
      return {
        account: acc,
        league: s.economy.league(),
        fetchedAt: hit?.fetchedAt ?? null,
        characters: hit?.characters ?? [],
        error,
      };
    };

    /** Fetches once per account at a time; later callers share the running request. */
    const load = (acc: string): Promise<CharacterState> => {
      const running = loads.get(acc);
      if (running) return running;
      const p = fetchCharacters(s.http, acc)
        .then(
          (chars) => {
            writeCache(ctx.store, acc, chars, Date.now());
            ctx.emit('changed');
            return state();
          },
          (err: unknown) => {
            if (err instanceof CharacterError) return state(err.message);
            ctx.log.error('character import failed', err);
            return state('Could not load the characters. See Logs for details.');
          },
        )
        .finally(() => loads.delete(acc));
      loads.set(acc, p);
      return p;
    };

    ctx.hotkeys.on('picker', () => ctx.overlay.toggle('picker'));
    ctx.settings.onChange(() => ctx.emit('changed'));

    ctx.handle('characters', (opts?: { refresh?: boolean }) => {
      const acc = account();
      if (!acc) return state();
      if (!opts?.refresh && readCache(ctx.store, acc)) return state();
      return load(acc);
    });
    ctx.handle('open-builds', async (ascendancy: string): Promise<Outcome<null>> => {
      if (typeof ascendancy !== 'string' || !isAscendancy(ascendancy))
        return { ok: false, error: 'Pick an ascendancy from the list.' };
      const url = checkNinjaUrl(buildsUrl(s.economy.league(), ascendancy));
      if (!url.ok) return url;
      await s.openExternal(url.value);
      return { ok: true, value: null };
    });
    ctx.handle('open-page', () => s.showAppPage(PAGE));
  },
});
