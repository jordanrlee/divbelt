import { definePlugin } from '@divbelt/plugin-api';
import { TradeClient, type SearchOptions, type SearchSpec } from '@divbelt/trade';
import { parseImport } from '../shared/importer';
import { manifest } from '../shared/manifest';
import type { Draft, ImportReport, LinkInput, LinkPatch, Outcome } from '../shared/types';
import { checkTradeUrl, linkLeague } from '../shared/url';
import { draftFromItem, emptyDraft, saveDraft, searchLink, type FromItemDeps } from './from-item';
import { LinkStore, MIGRATIONS } from './store';

export default definePlugin({
  manifest,
  migrations: MIGRATIONS,
  activate(ctx) {
    const s = ctx.services;
    const store = new LinkStore(ctx.db);
    const deps: FromItemDeps = {
      data: () => s.data(),
      trade: new TradeClient(),
      league: () => s.economy.league(),
    };
    let draft: Draft | null = null;
    let counter = 0;

    const changed = () => ctx.emit('changed');
    const publish = (d: Draft) => {
      if (draft && d.id < draft.id) return;
      draft = d;
      ctx.emit('draft', d);
    };
    /** Runs a store change and tells every window when it succeeds. */
    const mutate = <T>(out: Outcome<T>): Outcome<T> => {
      if (out.ok) changed();
      return out;
    };
    const options = (): SearchOptions => {
      const v = ctx.settings.get();
      return {
        minRatio: Number(v.minPercent) / 100,
        includeImplicits: Boolean(v.includeImplicits),
        onlineOnly: Boolean(v.onlineOnly),
        itemLevelSlack: null,
      };
    };

    ctx.hotkeys.on('save-item', () => {
      void (async () => {
        const id = ++counter;
        const loading = emptyDraft(id, deps.league());
        // the copy goes to the game, so the panel opens only after it
        const text = await s.captureItem();
        publish(
          text
            ? loading
            : {
                ...loading,
                state: 'error',
                error: 'No item under the cursor. Hover an item, then press the hotkey.',
              },
        );
        ctx.overlay.open('saved', { id });
        if (!text) return;
        try {
          publish(await draftFromItem(text, id, deps, options()));
        } catch (err) {
          ctx.log.error('trade link from item failed', err);
          publish({ ...loading, state: 'error', error: 'Could not read the item. See Logs for details.' });
        }
      })();
    });
    ctx.hotkeys.on('favorites', () => ctx.overlay.toggle('favorites'));

    ctx.handle('draft', () => draft);
    ctx.handle('save-draft', async (name: string, spec: SearchSpec) => {
      if (!draft || draft.state === 'loading') return draft;
      const base = draft;
      publish({ ...base, state: 'saving', error: null, name, spec });
      const next = await saveDraft(base, name, spec, store, deps);
      publish(next);
      if (next.state === 'saved') changed();
      return next;
    });
    ctx.handle('rename-draft', (name: string) => {
      if (!draft || draft.linkId === null) return draft;
      const out = mutate(store.update(draft.linkId, { name }));
      publish(out.ok ? { ...draft, name: out.value.name, error: null } : { ...draft, error: out.error });
      return draft;
    });

    ctx.handle('list', () => store.list());
    ctx.handle('favorites', () => store.favorites());
    ctx.handle('add-link', (input: LinkInput) => mutate(store.add(input)));
    ctx.handle('update-link', (id: number, patch: LinkPatch) => mutate(store.update(id, patch)));
    ctx.handle('update-search', async (id: number, spec: SearchSpec): Promise<Outcome<unknown>> => {
      const link = store.get(id);
      if (!link) return { ok: false, error: 'That link no longer exists.' };
      try {
        const url = await searchLink(spec, linkLeague(link.url) ?? deps.league(), deps);
        return mutate(store.update(id, { url }, spec));
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) };
      }
    });
    ctx.handle('delete-link', (id: number) => {
      const done = store.remove(id);
      if (done) changed();
      return done;
    });
    ctx.handle('open-link', async (id: number): Promise<Outcome<null>> => {
      const link = store.get(id);
      if (!link) return { ok: false, error: 'That link no longer exists.' };
      const url = checkTradeUrl(link.url);
      if (!url.ok) return url;
      await s.openExternal(url.value);
      store.touch(id);
      changed();
      return { ok: true, value: null };
    });
    ctx.handle('add-folder', (name: string, parentId: number | null) =>
      mutate(store.addFolder(name, parentId)),
    );
    ctx.handle('rename-folder', (id: number, name: string) => mutate(store.renameFolder(id, name)));
    ctx.handle('delete-folder', (id: number) => {
      const done = store.removeFolder(id);
      if (done) changed();
      return done;
    });
    ctx.handle('import', (text: string): Outcome<ImportReport> => {
      const parsed = parseImport(text, deps.league());
      if (!parsed.ok) return parsed;
      const report = store.importRows(parsed.value.rows);
      report.skipped.unshift(...parsed.value.skipped);
      if (report.added.length) changed();
      return { ok: true, value: report };
    });
    ctx.handle('export', () => JSON.stringify(store.exportFile(), null, 2));
    ctx.handle('copy-export', async () => {
      await s.clipboard.writeText(JSON.stringify(store.exportFile(), null, 2));
    });
  },
});
