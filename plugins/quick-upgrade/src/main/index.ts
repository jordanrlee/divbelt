import { definePlugin } from '@divbelt/plugin-api';
import { manifest } from '../shared/manifest';
import { choices, statCatalog } from '../shared/profiles';
import type { Choice, LastSearch, Profile, ProfilesInfo, Session } from '../shared/types';
import { AUTO, FROM_BUILD } from '../shared/types';
import { ProfileStore } from './profiles-store';
import { TRADE_SITE, tradeUrl } from './query';
import { planQuery, prepare, type Prepared, type UpgradeSettings } from './upgrade';

const EMPTY: Session = {
  id: 0,
  state: 'empty',
  error: null,
  item: null,
  choice: AUTO,
  query: null,
  queryError: null,
  openError: null,
  result: null,
};

export default definePlugin({
  manifest,
  activate(ctx) {
    const s = ctx.services;
    const profiles = new ProfileStore(ctx.store);
    let session: Session = EMPTY;
    let prepared: Prepared | null = null;
    let counter = 0;

    const settings = (): UpgradeSettings => {
      const v = ctx.settings.get();
      return {
        minPercent: Number(v.minPercent) || 100,
        capLevel: v.capLevel !== false,
        status: typeof v.status === 'string' ? v.status : 'securable',
      };
    };
    const publish = (next: Session) => {
      session = next;
      ctx.emit('session', session);
    };
    const validChoice = (c: unknown, list: Profile[]): string =>
      typeof c === 'string' && (c === AUTO || c === FROM_BUILD || list.some((p) => p.id === c)) ? c : AUTO;

    /** Rebuilds the search summary for the session's item and choice. */
    const replan = async (base: Session): Promise<Session> => {
      if (!prepared) return base;
      const plan = planQuery({
        prepared,
        choice: base.choice,
        profiles: profiles.list(),
        build: s.builds.active(),
        settings: settings(),
        league: s.economy.league(),
        data: await s.data(),
      });
      return 'error' in plan
        ? { ...base, query: null, queryError: plan.error }
        : { ...base, query: plan.query, queryError: null };
    };

    const find = async () => {
      const id = ++counter;
      const choice = validChoice(ctx.store.get('choice', AUTO), profiles.list());
      const base: Session = { ...EMPTY, id, choice };
      const text = await s.captureItem();
      if (id !== counter) return;
      prepared = null;
      if (!text) {
        publish({
          ...base,
          state: 'error',
          error: 'No item under the cursor. Hover an item, then press the hotkey.',
        });
        ctx.overlay.open('picker', { id });
        return;
      }
      try {
        const p = prepare(text, await s.data());
        if ('error' in p) {
          publish({ ...base, state: 'error', error: p.error });
        } else {
          prepared = p;
          publish(await replan({ ...base, state: 'ready', item: p.summary }));
        }
      } catch (err) {
        ctx.log.error('quick upgrade failed', err);
        publish({ ...base, state: 'error', error: 'Game data could not be loaded. See Logs for details.' });
      }
      ctx.overlay.open('picker', { id });
    };

    ctx.hotkeys.on('find', () => void find());
    ctx.handle('session', () => session);
    ctx.handle('choices', (): Choice[] => choices(profiles.list()));

    ctx.handle('choose', async (choice: string) => {
      if (session.state !== 'ready') return session;
      const c = validChoice(choice, profiles.list());
      ctx.store.set('choice', c);
      publish(await replan({ ...session, choice: c, openError: null }));
      return session;
    });

    // one browser search per confirm, where the user's trade login lifts the query limit
    ctx.handle('search', async (sessionId: number) => {
      const q = session.query;
      if (sessionId !== session.id || session.state !== 'ready' || !q || !session.item) return session;
      const url = tradeUrl(q.league, q.body);
      try {
        await s.openExternal(url);
      } catch (err) {
        ctx.log.error('quick upgrade could not open the browser', err);
        publish({ ...session, openError: 'The browser could not be opened. See Logs for details.' });
        return session;
      }
      const last: LastSearch = { at: Date.now(), item: session.item, query: q, url };
      ctx.store.set('last', last);
      publish({ ...session, state: 'done', openError: null, result: { url } });
      ctx.emit('last', last);
      return session;
    });

    ctx.handle('open', (url: string) => {
      if (typeof url === 'string' && url.startsWith(`${TRADE_SITE}/trade2/`)) void s.openExternal(url);
    });
    ctx.handle('last', () => ctx.store.get<LastSearch | null>('last', null));

    const changed = (list: Profile[]) => {
      ctx.emit('profiles', list);
      if (session.state === 'ready') void replan(session).then(publish);
      return list;
    };
    ctx.handle('profiles', (): ProfilesInfo => ({ profiles: profiles.list(), catalog: statCatalog() }));
    ctx.handle('save-profile', (p: Profile) => changed(profiles.save(p)));
    ctx.handle('add-profile', () => {
      const r = profiles.add();
      changed(r.profiles);
      return r.id;
    });
    ctx.handle('duplicate-profile', (id: string) => {
      const r = profiles.duplicate(id);
      changed(r.profiles);
      return r.id;
    });
    ctx.handle('remove-profile', (id: string) => {
      if (ctx.store.get('choice', AUTO) === id) ctx.store.set('choice', AUTO);
      if (session.choice === id && session.state === 'ready') session = { ...session, choice: AUTO };
      return changed(profiles.remove(id));
    });
    ctx.handle('reset-profile', (id: string) => changed(profiles.reset(id)));
    ctx.handle('reset-profiles', () => changed(profiles.resetAll()));

    ctx.handle('build', (): string | null => {
      const b = s.builds.active();
      if (!b) return null;
      const who = b.ascendancy || b.className || 'Build';
      return `${b.character ? `${b.character}, ` : ''}${who}, level ${b.level}`;
    });
    ctx.bus.on('build:changed', () => {
      ctx.emit('build');
      if (session.state === 'ready') void replan(session).then(publish);
    });
  },
});
