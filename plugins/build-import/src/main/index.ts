import { BuildParseError, type BuildSnapshot } from '@divbelt/build';
import { BuildImportError, importBuildInput, importNinjaCharacter } from '@divbelt/build/node';
import {
  CharacterError,
  fetchCharacters,
  normalizeAccountTag,
  type CharacterSummary,
} from '@divbelt/characters';
import { definePlugin } from '@divbelt/plugin-api';
import { summarizeAllocation } from '@divbelt/tree';
import { detailOf, passiveView } from '../shared/detail';
import { characterPath, importCharacterJson, LIST_PATH, parseCharacterList } from '../shared/ggg';
import { addImport, buildKey, isBuild, removeImport, toView } from '../shared/history';
import { manifest } from '../shared/manifest';
import { characterUrl, matchesCharacter, type NinjaHint } from '../shared/ninja';
import { isToolPage } from '../shared/tools';
import type {
  BuildView,
  GggCharacterRow,
  GggView,
  ImportState,
  NinjaView,
  Outcome,
  PassivesState,
} from '../shared/types';

const HISTORY = 'history';
const NINJA = 'ninja';
const MAX_JSON = 5_000_000;
const MAX_CODE = 2_000_000;

interface NinjaCache {
  account: string;
  fetchedAt: number;
  characters: CharacterSummary[];
}

const fail = <T>(error: string): Outcome<T> => ({ ok: false, error });

export default definePlugin({
  manifest,
  activate(ctx) {
    const s = ctx.services;

    const history = (): BuildSnapshot[] => {
      const list = ctx.store.get<unknown>(HISTORY, []);
      return Array.isArray(list) ? list.filter(isBuild) : [];
    };

    const state = (): ImportState => {
      const active = s.builds.active();
      const key = active ? buildKey(active) : null;
      return {
        active: active ? detailOf(active) : null,
        history: history().map((b) => ({ ...toView(b), active: buildKey(b) === key })),
      };
    };

    /** Stores the build in the history and makes it the active build of every tool. */
    const commit = (build: BuildSnapshot): Outcome<BuildView> => {
      ctx.store.set(HISTORY, addImport(history(), build));
      s.builds.setActive(build);
      ctx.emit('changed');
      return { ok: true, value: toView(build) };
    };

    const parse = (json: string, origin: string): Outcome<BuildView> => {
      try {
        return commit(importCharacterJson(json, origin));
      } catch (err) {
        if (err instanceof BuildParseError) return fail(err.message);
        ctx.log.error('character JSON import failed', err);
        return fail('Could not read this character. See Logs for details.');
      }
    };

    // the account's character list, kept for the account it was loaded for
    let gggList: { account: string | null; characters: GggCharacterRow[] } | null = null;
    let gggError: string | null = null;
    let gggLoad: Promise<void> | null = null;

    const gggView = (): GggView => {
      const st = s.ggg.status();
      const signedIn = st.available && st.signedIn;
      const list = signedIn && gggList?.account === st.account ? gggList : null;
      return {
        available: st.available,
        signedIn,
        account: signedIn ? st.account : null,
        loaded: !!list,
        characters: list?.characters ?? [],
        error: signedIn ? gggError : null,
      };
    };

    const loadGgg = (): Promise<void> => {
      if (gggLoad) return gggLoad;
      const account = s.ggg.status().account;
      gggLoad = s.ggg
        .get<unknown>(LIST_PATH)
        .then(
          (data) => {
            gggList = { account, characters: parseCharacterList(data) };
            gggError = null;
          },
          (err: unknown) => {
            ctx.log.warn('account character list failed', err);
            gggError = 'Path of Exile did not return your characters. Try again in a moment.';
          },
        )
        .catch((err: unknown) => {
          ctx.log.warn('account character list unreadable', err);
          gggError = 'Path of Exile returned a character list this tool cannot read.';
        })
        .finally(() => {
          gggLoad = null;
          ctx.emit('ggg');
        });
      return gggLoad;
    };

    ctx.handle('state', () => state());
    ctx.handle('activate', (key: string): Outcome<null> => {
      const build = history().find((b) => buildKey(b) === key);
      if (!build) return fail('This import is no longer in the list.');
      s.builds.setActive(build);
      ctx.emit('changed');
      return { ok: true, value: null };
    });
    ctx.handle('remove', (key: string) => {
      ctx.store.set(HISTORY, removeImport(history(), String(key)));
      ctx.emit('changed');
    });
    // the poe.ninja character opened last, so the code pasted from its page gets its name
    let ninjaHint: NinjaHint | null = null;

    /** Reads a pasted Path of Building code, build link or character JSON and makes it active. */
    const paste = async (text: string): Promise<Outcome<BuildView>> => {
      if (typeof text !== 'string' || !text.trim())
        return fail('Paste a Path of Building code, a build link or character JSON first.');
      const input = text.trim();
      if (input.startsWith('{')) {
        if (input.length > MAX_JSON) return fail('This text is too long to be one character.');
        return parse(input, 'Pasted character JSON');
      }
      if (input.length > MAX_CODE) return fail('This text is too long to be one build.');
      try {
        const { build } = await importBuildInput(input, s.http, Date.now());
        const hint = ninjaHint && matchesCharacter(ninjaHint, build, Date.now()) ? ninjaHint : null;
        return commit(
          hint ? { ...build, character: hint.name, league: hint.league, origin: hint.url } : build,
        );
      } catch (err) {
        if (err instanceof BuildImportError) return fail(err.message);
        ctx.log.error('build code import failed', err);
        return fail('Could not read this build. See Logs for details.');
      }
    };
    ctx.handle('paste', (text: string) => paste(text));
    ctx.handle('paste-clipboard', async () => paste(await s.clipboard.readText()));

    ctx.handle('passives', async (): Promise<PassivesState> => {
      const nodes = s.builds.active()?.tree?.nodes;
      if (!nodes?.length) return { passives: null, error: null };
      try {
        const { tree } = await s.passiveTree.load();
        return { passives: passiveView(summarizeAllocation(tree, nodes)), error: null };
      } catch (err) {
        ctx.log.warn('passive tree for the build summary failed', err);
        return { passives: null, error: 'The passive names could not load. Check the connection.' };
      }
    });
    ctx.handle('open-tool', (page: string) => {
      if (isToolPage(page)) s.showAppPage(page);
    });

    ctx.handle('ggg', async (opts?: { refresh?: boolean }): Promise<GggView> => {
      const view = gggView();
      if (!view.signedIn || (view.loaded && !opts?.refresh)) return view;
      await loadGgg();
      return gggView();
    });
    ctx.handle('ggg-sign-in', async (): Promise<Outcome<null>> => {
      if (!s.ggg.status().available) return fail('Path of Exile sign-in is not set up in this build.');
      try {
        await s.ggg.signIn();
      } catch (err) {
        ctx.log.warn('account sign-in did not finish', err);
        return fail('Sign-in did not finish. Try again.');
      }
      gggList = null;
      gggError = null;
      ctx.emit('ggg');
      return { ok: true, value: null };
    });
    ctx.handle('ggg-sign-out', async () => {
      await s.ggg.signOut();
      gggList = null;
      gggError = null;
      ctx.emit('ggg');
    });
    ctx.handle('ggg-import', async (name: string): Promise<Outcome<BuildView>> => {
      if (typeof name !== 'string' || !name || name.length > 64)
        return fail('Pick a character from the list.');
      if (!gggView().signedIn) return fail('Sign in to your Path of Exile account first.');
      let data: unknown;
      try {
        data = await s.ggg.get<unknown>(characterPath(name));
      } catch (err) {
        ctx.log.warn('account character import failed', err);
        return fail('Path of Exile did not return this character. Try again in a moment.');
      }
      return parse(JSON.stringify(data), 'Path of Exile account');
    });

    const tag = () => String(ctx.settings.get().accountTag ?? '').trim();
    const readNinja = (account: string): NinjaCache | null => {
      const hit = ctx.store.get<NinjaCache | null>(NINJA, null);
      if (!hit || !Array.isArray(hit.characters) || typeof hit.fetchedAt !== 'number') return null;
      return normalizeAccountTag(hit.account) === normalizeAccountTag(account) ? hit : null;
    };
    const ninjaView = (error: string | null = null): NinjaView => {
      const account = tag();
      const hit = account ? readNinja(account) : null;
      return {
        account,
        fetchedAt: hit?.fetchedAt ?? null,
        characters: hit?.characters ?? [],
        error,
      };
    };
    const ninjaLoads = new Map<string, Promise<NinjaView>>();
    const loadNinja = (account: string): Promise<NinjaView> => {
      const running = ninjaLoads.get(account);
      if (running) return running;
      const p = fetchCharacters(s.http, account)
        .then(
          (characters) => {
            ctx.store.set(NINJA, { account, fetchedAt: Date.now(), characters } satisfies NinjaCache);
            ctx.emit('ninja');
            return ninjaView();
          },
          (err: unknown) => {
            if (err instanceof CharacterError) return ninjaView(err.message);
            ctx.log.error('poe.ninja character list failed', err);
            return ninjaView('Could not load the characters. See Logs for details.');
          },
        )
        .finally(() => ninjaLoads.delete(account));
      ninjaLoads.set(account, p);
      return p;
    };

    ctx.handle('ninja', (opts?: { refresh?: boolean }) => {
      const account = tag();
      if (!account) return ninjaView();
      if (!opts?.refresh && readNinja(account)) return ninjaView();
      return loadNinja(account);
    });
    ctx.handle('open-ninja', async (name: string): Promise<Outcome<null>> => {
      const account = tag();
      const c = readNinja(account)?.characters.find((x) => x.name === name);
      const url = c ? characterUrl(account, c.leagueSlug, c.name) : null;
      if (!c || !url) return fail('This character is no longer in the list.');
      ninjaHint = { name: c.name, league: c.league, className: c.className, url, at: Date.now() };
      await s.openExternal(url);
      return { ok: true, value: null };
    });

    ctx.handle('ninja-import', async (name: string): Promise<Outcome<BuildView>> => {
      const account = normalizeAccountTag(tag());
      const c = account ? readNinja(account)?.characters.find((x) => x.name === name) : undefined;
      if (!account || !c) return fail('This character is no longer in the list.');
      try {
        const character = { account: account.replace('#', '-'), name: c.name, leagueSlug: c.leagueSlug };
        // the list's league is the name when poe.ninja gives one, else the slug, which the import looks up
        const league = c.league && c.league !== c.leagueSlug ? c.league : undefined;
        const { build } = await importNinjaCharacter({ ...character, league }, s.http, Date.now());
        return commit(build);
      } catch (err) {
        if (err instanceof BuildImportError) return fail(err.message);
        ctx.log.error('poe.ninja character import failed', err);
        return fail('Could not import this character. See Logs for details.');
      }
    });

    ctx.settings.onChange(() => ctx.emit('ninja'));
    ctx.bus.on('account:changed', () => {
      gggList = null;
      gggError = null;
      ctx.emit('ggg');
    });
    ctx.bus.on('build:changed', () => ctx.emit('changed'));
  },
});
