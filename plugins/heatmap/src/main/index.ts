import { definePlugin } from '@divbelt/plugin-api';
import { manifest } from '../shared/manifest';
import { DEFAULT_PICKS, type HeatmapPicks, type HeatmapState, type Outcome } from '../shared/types';
import {
  heatmapUrl,
  isValidPick,
  leagueSlug,
  parseBuildLeagues,
  pickFor,
  type ClassPick,
  type NinjaLeague,
} from '../shared/url';

const PICKS = 'picks';
const LEAGUES = 'leagues';
const INDEX_URL = 'https://poe.ninja/poe2/api/data/index-state';
const LEAGUES_TTL = 12 * 60 * 60 * 1000;

interface LeagueCache {
  fetchedAt: number;
  leagues: NinjaLeague[];
}

const isPicks = (v: unknown): v is HeatmapPicks =>
  isValidPick(v) && typeof (v as HeatmapPicks).league === 'string';

export default definePlugin({
  manifest,
  activate(ctx) {
    const s = ctx.services;
    const picks = (): HeatmapPicks => {
      const v = ctx.store.get<unknown>(PICKS, null);
      return isPicks(v)
        ? { className: v.className, ascendancy: v.ascendancy, league: v.league }
        : DEFAULT_PICKS;
    };
    const cached = (): LeagueCache | null => {
      const v = ctx.store.get<LeagueCache | null>(LEAGUES, null);
      return v && typeof v.fetchedAt === 'number' && Array.isArray(v.leagues) ? v : null;
    };

    let loading: Promise<NinjaLeague[]> | null = null;
    /** The build leagues of poe.ninja, fetched at most twice a day; the last list when it cannot be reached. */
    const leagues = (): Promise<NinjaLeague[]> => {
      const hit = cached();
      if (hit && Date.now() - hit.fetchedAt < LEAGUES_TTL) return Promise.resolve(hit.leagues);
      loading ??= s.http
        .getJson<unknown>(INDEX_URL)
        .then((res) => {
          const list = parseBuildLeagues(res.data);
          if (list.length)
            ctx.store.set(LEAGUES, { fetchedAt: Date.now(), leagues: list } satisfies LeagueCache);
          return list.length ? list : (hit?.leagues ?? []);
        })
        .catch((err: unknown) => {
          ctx.log.warn('poe.ninja league list failed', err);
          return hit?.leagues ?? [];
        })
        .finally(() => {
          loading = null;
        });
      return loading;
    };

    const activeClass = (): HeatmapState['active'] => {
      const b = s.builds.active();
      const pick = b ? pickFor(b.className, b.ascendancy) : null;
      return b && pick ? { ...pick, character: b.character, level: b.level } : null;
    };

    const open = async (pick: ClassPick, league: string): Promise<Outcome<string>> => {
      const name = league || s.economy.league();
      if (!name) return { ok: false, error: 'Pick a league first.' };
      const url = heatmapUrl(leagueSlug(name, await leagues()), pick);
      await s.openExternal(url);
      return { ok: true, value: url };
    };

    ctx.hotkeys.on('panel', () => ctx.overlay.toggle('picker'));

    ctx.handle('state', async (): Promise<HeatmapState> => ({
      picks: picks(),
      appLeague: s.economy.league(),
      leagues: await leagues(),
      active: activeClass(),
    }));
    ctx.handle('save', (next: HeatmapPicks): Outcome<null> => {
      if (!isPicks(next)) return { ok: false, error: 'Pick a class from the list.' };
      ctx.store.set(PICKS, { className: next.className, ascendancy: next.ascendancy, league: next.league });
      ctx.emit('changed');
      return { ok: true, value: null };
    });
    ctx.handle('open', () => {
      const p = picks();
      return open(p, p.league);
    });
    ctx.handle('open-active', (): Promise<Outcome<string>> | Outcome<string> => {
      const a = activeClass();
      if (!a) return { ok: false, error: 'Import a build first, then its class opens here.' };
      return open(a, picks().league);
    });

    ctx.bus.on('build:changed', () => ctx.emit('changed'));
    ctx.bus.on('settings:changed', () => ctx.emit('changed'));
  },
});
